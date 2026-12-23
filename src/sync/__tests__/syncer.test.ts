import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { newAppState } from '../../core/appState';
import type { Entry } from '../../core/types';
import { parseVehicles } from '../../core/vehicles';
import fixture from '../../core/__tests__/fixtures/vehicles.json';
import type { Sheet, Store } from '../../storage/store';
import { openStore } from '../../storage/store';
import { openNodeDb } from '../../storage/testing/nodeDb';
import type { Syncer } from '../syncer';
import { createSyncer } from '../syncer';
import { fakeClock } from '../testing/fakeClock';
import { fakeSheets, INSPECTIONS, ITEMS } from '../testing/fakeSheets';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const NOW = Date.parse('2026-12-22T17:00:00Z');
const lab: Sheet = { account: 'lab', sheetId: 'sheet-lab' };
const personal: Sheet = { account: 'personal', sheetId: 'sheet-personal' };

let folder: string;
let db: ReturnType<typeof openNodeDb>;
let store: Store;
let clock: ReturnType<typeof fakeClock>;
let google: ReturnType<typeof fakeSheets>;
let syncer: Syncer;
const onChange = jest.fn();

const startApp = () => {
  db = openNodeDb(join(folder, 'test.db'));
  store = openStore(db, parseVehicles(fixture));
  syncer = createSyncer({ store, client: google.client, now: clock.now, setTimer: clock.setTimer, onChange });
};
const restartApp = () => {
  clock.dropTimers();
  db.close();
  startApp();
};
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'sync-'));
  clock = fakeClock(NOW);
  google = fakeSheets();
  google.addSheet(lab);
  google.addSheet(personal);
  startApp();
});
afterEach(() => {
  db.close();
  rmSync(folder, { recursive: true });
});

/** Stores an entry with two checklist rows, as a Save does. */
const saved = (entryId: string, sheet: Sheet | null = lab) => {
  const entry: Entry = {
    entryId,
    flightId: 'E400-261222-01',
    savedAt: clock.now(),
    phase: 'post',
    aircraft: 'E400',
    buildProfile: null,
    rows: ['post.disarm', 'post.inspected'].map((id) => ({ id, group: 'Post-flight', label: id, checked: true, note: '' })),
    generalNote: '',
    plannedMinutes: null,
    payloadTimes: null,
    flightTimes: null,
  };
  store.saveEntry(newAppState(), entry, sheet);
};
const inSheet = (sheet: Sheet) => google.inspections(sheet).map((row) => row.entry_id);
const itemsInSheet = (sheet: Sheet) => google.items(sheet).map((row) => row.entry_id);
const waiting = () => store.waiting().map((s) => s.entry.entryId);
const appends = () => google.calls.filter((call) => call.startsWith('append')).length;

describe('sending', () => {
  test('AC-10.4: entries arrive in the order saved, with their Items rows, and stop waiting', async () => {
    ['A', 'B', 'C'].forEach((id) => saved(id));
    await syncer.sync();
    expect(inSheet(lab)).toEqual(['A', 'B', 'C']);
    expect(itemsInSheet(lab)).toEqual(['A', 'A', 'B', 'B', 'C', 'C']);
    expect(google.inspections(lab)[0]).toMatchObject({ flight_id: 'E400-261222-01', phase: 'post', total: 2 });
    expect(waiting()).toEqual([]);
    expect(store.entries()[0].syncedAt).toBe(NOW);
  });

  test('entries saved before a Sheet is connected keep waiting and hold nothing up', async () => {
    saved('A', null);
    saved('B');
    await syncer.sync();
    expect(inSheet(lab)).toEqual(['B']);
    expect(waiting()).toEqual(['A']);
  });

  test('columns the pilot added or moved are respected', async () => {
    google.addSheet(lab, ['my notes', ...INSPECTIONS].reverse(), ITEMS);
    saved('A');
    await syncer.sync();
    expect(google.inspections(lab)[0]).toMatchObject({ entry_id: 'A', aircraft: 'E400', 'my notes': null });
  });
});

describe('when Google cannot be reached', () => {
  test('it tries again after 10, 20, 40 seconds and so on, up to 5 minutes', async () => {
    google.setOnline(false);
    saved('A');
    await syncer.sync();
    const tries: number[] = [];
    let seen = google.calls.length;
    for (let second = 1; second <= 1220; second++) {
      await clock.advance(SECOND);
      if (google.calls.length > seen) tries.push(second);
      seen = google.calls.length;
    }
    // Waits of 10, 20, 40, 80, 160, 300, 300, 300 seconds.
    expect(tries).toEqual([10, 30, 70, 150, 310, 610, 910, 1210]);
    google.setOnline(true);
    await clock.advance(5 * MINUTE);
    expect(inSheet(lab)).toEqual(['A']);
  });

  test('a success starts the waits from 10 seconds again', async () => {
    google.setOnline(false);
    saved('A');
    await syncer.sync();
    await clock.advance(30 * SECOND);
    google.setOnline(true);
    await syncer.sync();
    google.setOnline(false);
    saved('B');
    await syncer.sync();
    google.setOnline(true);
    await clock.advance(10 * SECOND);
    expect(inSheet(lab)).toEqual(['A', 'B']);
  });

  test('later entries wait behind the one that failed', async () => {
    ['A', 'B', 'C'].forEach((id) => saved(id));
    google.failAppends('before_write');
    await syncer.sync();
    expect(inSheet(lab)).toEqual([]);
    await clock.advance(10 * SECOND);
    expect(inSheet(lab)).toEqual(['A', 'B', 'C']);
  });

  test('nothing waiting means no calls and no retries', async () => {
    await syncer.sync();
    await clock.advance(10 * MINUTE);
    expect(google.calls).toEqual([]);
  });
});

describe('when the reply is lost', () => {
  test('AC-10.3: one Inspections row and one set of Items rows after the retry', async () => {
    saved('A');
    saved('B');
    google.failAppends('after_write');
    await syncer.sync();
    expect(waiting()).toEqual(['A', 'B']);
    await clock.advance(3 * MINUTE);
    expect(inSheet(lab)).toEqual(['A', 'B']);
    expect(itemsInSheet(lab)).toEqual(['A', 'A', 'B', 'B']);
    expect(waiting()).toEqual([]);
  });

  test.each(['arrives_late', 'unknown_error'] as const)('%s: nothing is sent for 3 minutes, whatever asks for it', async (failure) => {
    saved('A');
    google.failAppends(failure);
    await syncer.sync();
    await clock.advance(MINUTE);
    await syncer.sync();
    restartApp();
    await syncer.sync();
    await clock.advance(2 * MINUTE - 1);
    expect(appends()).toBe(1);
    google.landLate();
    await clock.advance(1);
    expect(inSheet(lab)).toEqual(['A']);
    expect(waiting()).toEqual([]);
  });

  test('the 3 minutes start when the reply is given up on, not when it was sent', async () => {
    saved('A');
    google.failAppends('arrives_late');
    google.whileAppending(() => void clock.pass(30 * SECOND));
    await syncer.sync();
    await clock.advance(3 * MINUTE - 1);
    expect(appends()).toBe(1);
    await clock.advance(1);
    expect(appends()).toBe(2);
  });

  test('closing the app before any reply still leaves the wait in place', async () => {
    saved('A');
    google.whileAppending(() => {
      expect(store.waiting()[0].sentAt).toBe(NOW);
    });
    await syncer.sync();
    expect(waiting()).toEqual([]);
  });

  test('a refused send that surely wrote nothing does not cause the wait', async () => {
    saved('A');
    google.failAppends('before_write');
    await syncer.sync();
    await syncer.sync();
    expect(inSheet(lab)).toEqual(['A']);
  });
});

describe('more than one Sheet', () => {
  test('AC-11.1: entries go to the Sheet they were saved under', async () => {
    saved('A', lab);
    saved('B', personal);
    saved('C', lab);
    await syncer.sync();
    expect(inSheet(lab)).toEqual(['A', 'C']);
    expect(inSheet(personal)).toEqual(['B']);
  });

  test('AC-11.2: a refused sign-in is reported, not retried on a timer, and leaves the other account working', async () => {
    google.refuseSignIn('lab');
    saved('A', lab);
    saved('B', personal);
    await syncer.sync();
    expect(inSheet(personal)).toEqual(['B']);
    expect(syncer.status()).toEqual({ waiting: 1, attention: [{ sheet: lab, problem: 'sign_in', missing: [] }] });
    const calls = google.calls.length;
    await clock.advance(60 * MINUTE);
    expect(google.calls).toHaveLength(calls);
  });

  test('two Sheets under one account are kept apart', async () => {
    const second = { account: 'lab', sheetId: 'sheet-lab-2' };
    google.addSheet(second);
    saved('A', lab);
    saved('B', second);
    await syncer.sync();
    expect(inSheet(lab)).toEqual(['A']);
    expect(inSheet(second)).toEqual(['B']);
  });

  test('one Sheet used from two accounts still gets the entries of the account that works', async () => {
    google.refuseSignIn('lab');
    saved('A', lab);
    saved('B', { account: 'personal', sheetId: lab.sheetId });
    await syncer.sync();
    expect(inSheet(lab)).toEqual(['B']);
    expect(waiting()).toEqual(['A']);
  });

  test('one Sheet waiting to retry does not make the other one wait', async () => {
    google.failAppends('before_write');
    saved('A', lab);
    saved('B', personal);
    await syncer.sync();
    expect(inSheet(personal)).toEqual(['B']);
  });
});

describe('a Sheet that cannot be used', () => {
  test.each([
    ['a renamed header', INSPECTIONS.map((h) => (h === 'takeoff_at' ? 'took off' : h)), ITEMS.slice(1), ['Inspections: takeoff_at', 'Items: entry_id']],
    ['a missing tab', null, ITEMS, ['Inspections tab']],
    ['another missing tab', INSPECTIONS, null, ['Items tab']],
  ])('%s: sends nothing there and says what is missing', async (_name, inspections, items, missing) => {
    google.addSheet(lab, inspections, items);
    saved('A', lab);
    saved('B', personal);
    await syncer.sync();
    expect(appends()).toBe(1);
    expect(inSheet(personal)).toEqual(['B']);
    expect(syncer.status()).toEqual({ waiting: 1, attention: [{ sheet: lab, problem: 'headers_missing', missing }] });
  });

  test('a deleted Sheet is reported', async () => {
    const deleted = { account: 'lab', sheetId: 'deleted' };
    saved('A', deleted);
    await syncer.sync();
    expect(syncer.status().attention).toEqual([{ sheet: deleted, problem: 'sheet_unusable', missing: [] }]);
  });

  test('once fixed, the next sync sends everything and the report is gone', async () => {
    google.addSheet(lab, null);
    saved('A');
    await syncer.sync();
    google.addSheet(lab);
    await syncer.sync();
    expect(inSheet(lab)).toEqual(['A']);
    expect(syncer.status()).toEqual({ waiting: 0, attention: [] });
  });
});

test('being offline or busy is not reported as something to fix', async () => {
  google.setOnline(false);
  saved('A');
  await syncer.sync();
  expect(syncer.status()).toEqual({ waiting: 1, attention: [] });
});

describe('asking again', () => {
  test('two syncs at once send each entry once', async () => {
    saved('A');
    await Promise.all([syncer.sync(), syncer.sync()]);
    expect(inSheet(lab)).toEqual(['A']);
    expect(appends()).toBe(1);
  });

  test('an entry saved during a sync is sent too', async () => {
    saved('A');
    google.whileAppending(() => {
      saved('B');
      void syncer.sync();
    });
    await syncer.sync();
    expect(inSheet(lab)).toEqual(['A', 'B']);
  });

  test('a sync tries at once, without waiting for the retry timer', async () => {
    google.setOnline(false);
    saved('A');
    await syncer.sync();
    google.setOnline(true);
    await syncer.sync();
    expect(inSheet(lab)).toEqual(['A']);
    const calls = google.calls.length;
    await clock.advance(10 * MINUTE);
    expect(google.calls).toHaveLength(calls);
  });

  test('asking many times while offline leaves only one retry timer', async () => {
    google.setOnline(false);
    saved('A');
    for (let i = 0; i < 3; i++) await syncer.sync();
    expect(clock.pending()).toBe(1);
  });

  test("one Sheet's retry leaves another Sheet's longer wait alone", async () => {
    google.setOnline(false);
    saved('A', lab);
    await syncer.sync();
    await clock.advance(30 * SECOND);
    google.setOnline(true);
    google.failAppends('before_write', 'before_write');
    saved('B', personal);
    await syncer.sync();
    google.calls.length = 0;
    await clock.advance(10 * SECOND);
    expect(google.calls).toEqual(['read sheet-personal', 'append sheet-personal']);
  });
});

describe('telling the screens', () => {
  /** How many were waiting each time the screens were told. */
  const heard = () => {
    const seen: number[] = [];
    onChange.mockImplementation(() => seen.push(store.waiting().length));
    return seen;
  };
  afterEach(() => onChange.mockReset());

  test('after each entry, so a long queue counts down', async () => {
    const seen = heard();
    saved('A');
    saved('B');
    await syncer.sync();
    expect(seen.slice(0, 2)).toEqual([1, 0]);
  });

  test('when a run ends in trouble, with the trouble already in the status', async () => {
    google.refuseSignIn('lab');
    saved('A');
    let attention = 0;
    onChange.mockImplementation(() => (attention = syncer.status().attention.length));
    await syncer.sync();
    expect(attention).toBe(1);
  });

  test('on a retry too', async () => {
    google.setOnline(false);
    saved('A');
    await syncer.sync();
    google.setOnline(true);
    const seen = heard();
    await clock.advance(10 * SECOND);
    expect(seen).toContain(0);
  });
});
