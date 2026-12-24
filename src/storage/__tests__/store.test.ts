import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { chooseAircraft, createProfile, currentAircraft, currentFlightId, newAppState, newFlight, save, tapRow } from '../../core/appState';
import { flightTimer, setGeneralNote, setNote, setPlannedMinutes, tabRows } from '../../core/checklist';
import type { AppState, Entry } from '../../core/types';
import { parseVehicles } from '../../core/vehicles';
import fixture from '../../core/__tests__/fixtures/vehicles.json';
import type { Sheet } from '../store';
import { openStore } from '../store';
import { openNodeDb } from '../testing/nodeDb';

const vehicles = parseVehicles(fixture);
const MINUTE = 60_000;
const NOW = new Date(2026, 11, 22, 9).getTime();
const ucsc: Sheet = { account: 'lab', sheetId: 'sheet-lab' };
const personal: Sheet = { account: 'personal', sheetId: 'sheet-personal' };

let folder: string;
let db: ReturnType<typeof openNodeDb>;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'checklist-'));
  db = openNodeDb(join(folder, 'test.db'));
});
afterEach(() => {
  db.close();
  rmSync(folder, { recursive: true });
});

const open = (config = vehicles) => openStore(db, config);
/** Closes the database file and opens it again, as when the app is closed and relaunched. */
const reopen = (config = vehicles) => {
  db.close();
  db = openNodeDb(join(folder, 'test.db'));
  return open(config);
};

const edit = (state: AppState, change: (c: AppState['checklist']) => AppState['checklist']): AppState => ({
  ...state,
  checklist: change(state.checklist),
});
const e400 = () => chooseAircraft(newAppState(), vehicles.e400);

/** Saves Pre-flight with every row checked. */
const savePre = (state: AppState, id: string, now = NOW): { state: AppState; entry: Entry } => {
  const aircraft = currentAircraft(state);
  if (!aircraft) throw new Error('expected an aircraft');
  const checked = tabRows(state.checklist, aircraft, 'pre', now).rows.reduce(
    (s, row) => (row.checked ? s : tapRow(s, row.id, now)),
    state,
  );
  const result = save(edit(checked, (c) => setPlannedMinutes(c, 25)), 'pre', id, now);
  if (!result.ok) throw new Error(`expected a Save, got ${JSON.stringify(result)}`);
  return result;
};
/** Entries A, B and C from three flights, stored in that order. */
const storeThree = (sheets: (Sheet | null)[] = [null, null, null], times = [0, 1, 2]) => {
  const store = open();
  let state = e400();
  ['A', 'B', 'C'].forEach((id, i) => {
    const saved = savePre(newFlight(state), id, NOW + times[i] * MINUTE);
    store.saveEntry(saved.state, saved.entry, sheets[i]);
    state = saved.state;
  });
  return state;
};
const ids = (stored: { entry: Entry }[]) => stored.map((s) => s.entry.entryId);

describe('the app state', () => {
  test('is blank at first launch', () => {
    expect(open().load()).toEqual({ state: newAppState(), unreadable: false });
    expect(open().waiting()).toEqual([]);
  });

  test('comes back exactly as it was, half-finished flight and all', () => {
    let state = tapRow(tapRow(e400(), 'payload.lens_clean', NOW), 'pre.airframe.props', NOW);
    state = edit(state, (c) => setPlannedMinutes(setGeneralNote(setNote(c, 'pre.nav.gps', 'weak'), 'pre', 'windy'), 25));
    state = tapRow(tapRow(state, 'payload.soak', NOW), 'fly.armed', NOW);
    open().saveState(state);
    expect(reopen().load()).toEqual({ state, unreadable: false });
  });

  test('comes back when a profile was made but no aircraft chosen yet', () => {
    const made = createProfile(newAppState(), vehicles, { name: 'Hex v2', code: 'HEXV', gear: {} });
    if (!made.ok) throw new Error(made.problem);
    open().saveState(made.state);
    expect(reopen().load()).toEqual({ state: made.state, unreadable: false });
  });

  test('keeps only the latest', () => {
    const store = open();
    store.saveState(e400());
    store.saveState(tapRow(e400(), 'pre.airframe.props', NOW));
    expect(reopen().load().state.checklist.tabs.pre.checked).toEqual({ 'pre.airframe.props': true });
  });

  test('AC-6.3 and AC-8.1: timers are right when reopened 20 minutes later', () => {
    open().saveState(tapRow(tapRow(e400(), 'payload.soak', NOW), 'fly.armed', NOW));
    const { state } = reopen().load();
    const later = NOW + 20 * MINUTE;
    expect(flightTimer(state.checklist, later)?.elapsedMs).toBe(20 * MINUTE);
    expect(tapRow(state, 'payload.calibrated', later).checklist.payloadTimes.calibratedAt).toBe(later);
  });

  test('AC-5.2 and AC-5.3: a profile shows the same rows, and flight numbers carry on', () => {
    const made = createProfile(newAppState(), vehicles, { name: 'Hex v2', code: 'HEXV', gear: { rfd: true } });
    if (!made.ok) throw new Error(made.problem);
    const flown = savePre(chooseAircraft(made.state, vehicles.custom, 'HEXV'), 'A').state;
    open().saveState(flown);
    const { state } = reopen().load();
    const rows = (s: AppState) => tabRows(s.checklist, currentAircraft(s)!, 'pre', NOW).rows;
    expect(rows(state)).toEqual(rows(flown));
    expect(rows(state).map((r) => r.id)).toContain('pre.links.rfd');
    expect(currentFlightId(newFlight(state), NOW)).toBe('HEXV-261222-02');
  });

  test('a gear change in a new app version shows up in a stored flight', () => {
    open().saveState(tapRow(e400(), 'pre.airframe.props', NOW));
    const updated = { ...vehicles, e400: { ...vehicles.e400, gear: { ...vehicles.e400.gear, adsbOut: false } } };
    const { state } = reopen(updated).load();
    const shown = tabRows(state.checklist, currentAircraft(state)!, 'pre', NOW);
    expect(shown.rows.map((r) => r.id)).not.toContain('pre.links.adsb_out');
    expect(shown.done).toBe(1);
  });
});

describe('saved entries', () => {
  test('AC-10.4: come back in the order saved, even if the phone clock moved backwards', () => {
    storeThree([null, null, null], [10, 5, 1]);
    expect(ids(reopen().entries())).toEqual(['A', 'B', 'C']);
    expect(ids(open().waiting())).toEqual(['A', 'B', 'C']);
  });

  test('are stored with the state', () => {
    const state = storeThree();
    expect(reopen().load().state).toEqual(state);
  });

  test('come back exactly as saved, whatever changes later', () => {
    const { state, entry } = savePre(e400(), 'A');
    const store = open();
    store.saveEntry(state, entry, ucsc);
    store.saveState(edit(newFlight(state), (c) => setGeneralNote(c, 'pre', 'changed')));
    expect(reopen().entries()).toEqual([{ entry, sheet: ucsc, syncedAt: null, sentAt: null }]);
  });
});

describe('AC-10.8: a Save is stored completely or not at all', () => {
  test('when the entry cannot be stored, the state is not either', () => {
    const store = open();
    const first = savePre(e400(), 'A');
    store.saveEntry(first.state, first.entry, null);
    const again = savePre(newFlight(first.state), 'A');
    expect(() => store.saveEntry(again.state, again.entry, null)).toThrow();
    expect(reopen().load().state).toEqual(first.state);
    expect(ids(open().entries())).toEqual(['A']);
  });

  test('when the state cannot be stored, the entry is not either', () => {
    const store = open();
    db.exec('DROP TABLE state');
    const { state, entry } = savePre(e400(), 'A');
    expect(() => store.saveEntry(state, entry, null)).toThrow();
    expect(reopen().entries()).toEqual([]);
  });

  test('a change that cannot be stored is reported', () => {
    const store = open();
    db.exec('DROP TABLE state');
    expect(() => store.saveState(e400())).toThrow();
  });
});

test('a synced entry stops waiting but stays in the full list', () => {
  storeThree();
  open().markSynced('B', NOW + 30 * MINUTE);
  const store = reopen();
  expect(ids(store.waiting())).toEqual(['A', 'C']);
  expect(store.entries().map((s) => [s.entry.entryId, s.syncedAt])).toEqual([
    ['A', null],
    ['B', NOW + 30 * MINUTE],
    ['C', null],
  ]);
});

describe('which Sheet an entry goes to', () => {
  const sheets = () => open().entries().map((s) => s.sheet);

  test('AC-11.1: an entry keeps the Sheet it was saved under when another is connected', () => {
    storeThree([ucsc, personal, ucsc]);
    reopen().connect({ ...personal, name: 'Mine' }, newAppState());
    expect(sheets()).toEqual([ucsc, personal, ucsc]);
  });

  test('AC-11.4: entries with no Sheet go to the first one connected', () => {
    storeThree([null, personal, null]);
    open().connect({ ...ucsc, name: 'Lab' }, newAppState());
    open().connect({ ...personal, name: 'Mine' }, newAppState());
    expect(sheets()).toEqual([ucsc, personal, ucsc]);
  });
});

describe('stored state that cannot be read', () => {
  test.each([
    ['damaged', '{"checklist":'],
    ['from a newer app version', '{"version":2,"chosen":null}'],
    ['for an aircraft this app does not know', '{"version":1,"chosen":{"vehicleId":"x9","profileCode":null}}'],
    ['not a state at all', 'null'],
  ])('%s: starts blank, says so once, and keeps the copy and the entries', (_name, bad) => {
    storeThree();
    db.run('UPDATE state SET json = ?', [bad]);
    expect(reopen().load()).toEqual({ state: newAppState(), unreadable: true });
    expect(ids(open().entries())).toEqual(['A', 'B', 'C']);
    expect(db.all('SELECT json FROM unreadable_state')).toEqual([expect.objectContaining({ json: bad })]);
    expect(reopen().load()).toEqual({ state: newAppState(), unreadable: false });
  });
});

test('the time an entry was sent is kept when reopened, and can be taken back', () => {
  storeThree();
  open().markSent('B', NOW);
  expect(reopen().entries().map((s) => s.sentAt)).toEqual([null, NOW, null]);
  open().markSent('B', null);
  expect(open().entries().map((s) => s.sentAt)).toEqual([null, null, null]);
});

test('a database from before sent times opens with its entries and state', () => {
  const state = storeThree([ucsc, null, null]);
  db.exec('ALTER TABLE entries DROP COLUMN sent_at');
  const store = reopen();
  expect(store.load()).toEqual({ state, unreadable: false });
  expect(store.entries().map((s) => [s.entry.entryId, s.sheet, s.sentAt])).toEqual([['A', ucsc, null], ['B', null, null], ['C', null, null]]);
});

test('AC-11.5: moving stuck entries changes only the waiting ones of that Sheet, and sends them afresh', () => {
  storeThree([ucsc, ucsc, personal]);
  const store = open();
  store.markSynced('A', NOW);
  store.markSent('B', NOW);
  const other: Sheet = { account: 'lab', sheetId: 'sheet-new' };
  store.moveWaiting(ucsc, other);
  expect(reopen().entries().map((s) => [s.sheet, s.syncedAt, s.sentAt])).toEqual([
    [ucsc, NOW, null],
    [other, null, null],
    [personal, null, null],
  ]);
  // The same Sheet through another account is a different place.
  open().moveWaiting({ account: 'personal', sheetId: 'sheet-new' }, ucsc);
  expect(open().entries().map((s) => s.sheet)).toEqual([ucsc, other, personal]);
});

describe('the connection to Google', () => {
  const log = { ...ucsc, name: 'Calypso flight log' };

  test('is empty at first, and is kept when reopened', () => {
    expect(open().connection()).toEqual({ account: null, sheet: null });
    open().setAccount('ucsc');
    expect(reopen().connection()).toEqual({ account: 'ucsc', sheet: null });
    open().connect(log, newAppState());
    expect(reopen().connection()).toEqual({ account: log.account, sheet: log });
  });

  test('another account, or none, starts without a Log Sheet', () => {
    open().connect(log, newAppState());
    open().setAccount('personal');
    expect(open().connection()).toEqual({ account: 'personal', sheet: null });
    open().setAccount(null);
    expect(reopen().connection()).toEqual({ account: null, sheet: null });
  });

  test('connecting stores the Sheet, its entries and the raised numbers together or not at all', () => {
    storeThree([null, null, null]);
    const raised = { ...newAppState(), lastNumbers: { 'E400-261222': 7 } };
    db.exec("CREATE TRIGGER full BEFORE INSERT ON state BEGIN SELECT RAISE(ABORT, 'full'); END");
    expect(() => open().connect(log, raised)).toThrow('full');
    expect(open().connection()).toEqual({ account: null, sheet: null });
    expect(open().entries().map((s) => s.sheet)).toEqual([null, null, null]);
    db.exec('DROP TRIGGER full');
    open().connect(log, raised);
    expect(reopen().load().state.lastNumbers).toEqual({ 'E400-261222': 7 });
  });
});
