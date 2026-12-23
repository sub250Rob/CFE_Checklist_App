import * as core from '../checklist';
import {
  canReset,
  flightTimer,
  hasUnloggedFlightTimes,
  needsNewFlight,
  newChecklist,
  resetTab,
  saveTab,
  setFlyingAgain,
  setGeneralNote,
  setNote,
  setPlannedMinutes,
  toggleLanded,
} from '../checklist';
import type { Aircraft, Checklist, ChecklistTab, Entry, LogTab, SaveStamp } from '../types';
import { parseVehicles } from '../vehicles';
import fixture from './fixtures/vehicles.json';

const vehicles = parseVehicles(fixture);
const m300: Aircraft = { vehicle: vehicles.m300 };
const e400: Aircraft = { vehicle: vehicles.e400 };

const MINUTE = 60_000;
const NOW = Date.parse('2026-12-22T09:00:00-08:00');
const minutesBefore = (n: number) => NOW - n * MINUTE;

// Most tests don't care about the time, so these fill in NOW.
const toggleRow = (c: Checklist, id: string, now = NOW) => core.toggleRow(c, id, now);
const tabRows = (c: Checklist, aircraft: Aircraft, tab: ChecklistTab, now = NOW) => core.tabRows(c, aircraft, tab, now);
const warnings = (c: Checklist, aircraft: Aircraft, now = NOW) => core.warnings(c, aircraft, now);

const stamp = (n: number): SaveStamp => ({
  entryId: `entry-${n}`,
  flightId: 'E400-261222-01',
  savedAt: NOW + n * MINUTE,
});

/** Checks every row the aircraft shows on a tab, with the soak started 10 minutes ago and a planned time typed in. */
const complete = (checklist: Checklist, tab: ChecklistTab, aircraft = e400): Checklist => {
  const at = (id: string) => (id === 'payload.soak' ? minutesBefore(10) : NOW);
  const done = tabRows(checklist, aircraft, tab).rows.reduce(
    (c, row) => (row.checked ? c : toggleRow(c, row.id, at(row.id))),
    checklist,
  );
  return tab === 'pre' ? setPlannedMinutes(done, 25) : done;
};

/** Saves a tab that is expected to save. */
const save = (checklist: Checklist, tab: LogTab, n = 1, aircraft = e400): { checklist: Checklist; entry: Entry } => {
  const result = saveTab(checklist, aircraft, tab, stamp(n));
  if (!result.ok) throw new Error(`expected a Save, got ${JSON.stringify(result)}`);
  return result;
};

const row = (checklist: Checklist, tab: ChecklistTab, id: string) =>
  tabRows(checklist, e400, tab).rows.find((r) => r.id === id);

describe('AC-4.1: tapping rows', () => {
  test('checks an unchecked row, clears a checked one, and the count follows', () => {
    const start = newChecklist();
    expect(tabRows(start, e400, 'post')).toMatchObject({ done: 0, total: 4 });

    const checked = toggleRow(start, 'post.disarmed');
    expect(row(checked, 'post', 'post.disarmed')?.checked).toBe(true);
    expect(tabRows(checked, e400, 'post')).toMatchObject({ done: 1, total: 4 });

    const cleared = toggleRow(checked, 'post.disarmed');
    expect(row(cleared, 'post', 'post.disarmed')?.checked).toBe(false);
    expect(tabRows(cleared, e400, 'post')).toMatchObject({ done: 0, total: 4 });
  });

  test('a row with only a note is not counted as done', () => {
    expect(tabRows(setNote(newChecklist(), 'post.packed', 'staying on site'), e400, 'post').done).toBe(0);
  });
});

test('an unknown row ID fails loudly', () => {
  expect(() => toggleRow(newChecklist(), 'pre.nope')).toThrow(/pre\.nope/);
});

describe('AC-4.2 and AC-4.4: Reset', () => {
  const everyTab: ChecklistTab[] = ['payload', 'pre', 'fly', 'post'];
  /** Everything checked on all four tabs, with both log tabs saved so Reset is allowed. */
  const allDone = () => {
    const checked = everyTab.reduce((c, tab) => complete(c, tab), newChecklist());
    return save(save(checked, 'pre').checklist, 'post').checklist;
  };

  test.each(everyTab)('on %s clears that tab and leaves the others as they were', (tab) => {
    const before = allDone();
    const after = resetTab(before, tab);
    expect(tabRows(after, e400, tab).done).toBe(0);
    for (const other of everyTab.filter((t) => t !== tab)) {
      expect(tabRows(after, e400, other)).toEqual(tabRows(before, e400, other));
      expect(tabRows(after, e400, other).done).toBeGreaterThan(0);
    }
  });
});

describe('AC-10.1: planned mission time', () => {
  test.each([
    [null, false],
    [0, false],
    [-5, false],
    [12.5, false],
    [25, true],
  ])('%s minutes: done is %s', (minutes, done) => {
    expect(row(setPlannedMinutes(newChecklist(), minutes), 'pre', 'pre.plan.planned_min')?.checked).toBe(done);
  });

  test('tapping the row neither checks it nor counts as an unsaved change', () => {
    const tapped = toggleRow(newChecklist(), 'pre.plan.planned_min');
    expect(row(tapped, 'pre', 'pre.plan.planned_min')?.checked).toBe(false);
    expect(canReset(tapped, 'pre')).toBe(true);
  });
});

describe('AC-10.1: Save needs a check or a note on every row', () => {
  const oneLeft = () => toggleRow(complete(newChecklist(), 'pre'), 'pre.links.beacon');

  test('is refused with an unchecked row that has no note, and names the row', () => {
    expect(saveTab(oneLeft(), e400, 'pre', stamp(1))).toEqual({
      ok: false,
      reason: 'rows_incomplete',
      rowIds: ['pre.links.beacon'],
    });
  });

  test('is still refused when the note is only spaces', () => {
    expect(saveTab(setNote(oneLeft(), 'pre.links.beacon', '  '), e400, 'pre', stamp(1)).ok).toBe(false);
  });

  test('is accepted once the row has a note, and the entry carries it', () => {
    const { entry } = save(setNote(oneLeft(), 'pre.links.beacon', 'battery dead'), 'pre');
    expect(entry.rows.find((r) => r.id === 'pre.links.beacon')).toEqual({
      id: 'pre.links.beacon',
      group: 'Links',
      label: 'Recovery beacon on and broadcasting',
      checked: false,
      note: 'battery dead',
    });
  });
});

describe('AC-4.3: Reset on a log tab waits for Save', () => {
  const saved = () => save(complete(newChecklist(), 'pre'), 'pre').checklist;

  test.each<[string, (c: Checklist) => Checklist]>([
    ['a check', (c) => toggleRow(c, 'pre.nav.gps')],
    ['a row note', (c) => setNote(c, 'pre.nav.gps', '27 satellites')],
    ['a general note', (c) => setGeneralNote(c, 'pre', 'windy')],
    ['the planned time', (c) => setPlannedMinutes(c, 30)],
  ])('changing %s after a Save locks Reset', (_name, change) => {
    const changed = change(saved());
    expect(canReset(changed, 'pre')).toBe(false);
    expect(resetTab(changed, 'pre')).toBe(changed);
  });

  test('rewording a saved note, or swapping one check for another, locks Reset', () => {
    const noted = setNote(toggleRow(complete(newChecklist(), 'pre'), 'pre.nav.gps'), 'pre.nav.gps', 'weak');
    const saved1 = save(noted, 'pre').checklist;
    expect(canReset(setNote(saved1, 'pre.nav.gps', 'lost'), 'pre')).toBe(false);
    expect(canReset(toggleRow(toggleRow(saved1, 'pre.nav.gps'), 'pre.nav.barometer'), 'pre')).toBe(false);
  });

  test('changing Flying again locks Post-flight Reset', () => {
    expect(canReset(setFlyingAgain(newChecklist(), true), 'post')).toBe(false);
  });

  test('is allowed straight after Save', () => {
    expect(canReset(complete(newChecklist(), 'pre'), 'pre')).toBe(false);
    expect(canReset(saved(), 'pre')).toBe(true);
  });

  test('is allowed again when a mis-tap or a note is undone', () => {
    const misTap = toggleRow(toggleRow(saved(), 'pre.airframe.props'), 'pre.airframe.props');
    const note = setNote(setNote(saved(), 'pre.nav.gps', 'x'), 'pre.nav.gps', ' ');
    expect(canReset(misTap, 'pre')).toBe(true);
    expect(canReset(note, 'pre')).toBe(true);
  });

  test('clears notes, the general note and the planned time, and can then be repeated', () => {
    const noted = setGeneralNote(setNote(complete(newChecklist(), 'pre'), 'pre.nav.gps', '27 satellites'), 'pre', 'windy');
    const after = resetTab(save(noted, 'pre').checklist, 'pre');
    expect(after.tabs.pre).toEqual(newChecklist().tabs.pre);
    expect(canReset(after, 'pre')).toBe(true);
  });

  test('is never locked on Payload or Fly', () => {
    const c = toggleRow(toggleRow(newChecklist(), 'payload.lens_clean'), 'fly.armed');
    expect(canReset(c, 'payload')).toBe(true);
    expect(canReset(c, 'fly')).toBe(true);
  });
});

describe('AC-8.6: Flying again', () => {
  const landed = () => toggleRow(toggleRow(newChecklist(), 'post.disarmed'), 'post.inspected');

  test('on, it hides the cleaned and packed rows and Post-flight saves without them', () => {
    const c = setFlyingAgain(landed(), true);
    expect(tabRows(c, e400, 'post')).toMatchObject({ done: 2, total: 2 });
    expect(save(c, 'post').entry.rows.map((r) => r.id)).toEqual(['post.disarmed', 'post.inspected']);
  });

  test('off, those rows need a check or a note', () => {
    const c = setFlyingAgain(setFlyingAgain(landed(), true), false);
    expect(saveTab(c, e400, 'post', stamp(1))).toMatchObject({ rowIds: ['post.cleaned', 'post.packed'] });
  });

  test('turning it off brings back what was checked on them', () => {
    const c = setFlyingAgain(setFlyingAgain(toggleRow(landed(), 'post.cleaned'), true), false);
    expect(row(c, 'post', 'post.cleaned')?.checked).toBe(true);
  });

  test('Post-flight Reset turns it off', () => {
    const saved = save(setFlyingAgain(landed(), true), 'post').checklist;
    expect(tabRows(resetTab(saved, 'post'), e400, 'post').total).toBe(4);
  });
});

describe('AC-10.6 and AC-10.7: saving again', () => {
  test('after a change it makes a second entry and leaves the first as it was', () => {
    const first = save(setGeneralNote(complete(newChecklist(), 'pre'), 'pre', 'calm'), 'pre', 1);
    const copy = JSON.parse(JSON.stringify(first.entry));
    const second = save(setPlannedMinutes(setGeneralNote(first.checklist, 'pre', 'windy'), 40), 'pre', 2);

    expect(second.entry).toMatchObject({
      entryId: 'entry-2',
      flightId: first.entry.flightId,
      phase: 'pre',
      savedAt: Date.parse('2026-12-22T09:02:00-08:00'),
      generalNote: 'windy',
      plannedMinutes: 40,
    });
    expect(first.entry).toEqual(copy);
    expect(first.entry).toMatchObject({ entryId: 'entry-1', generalNote: 'calm', plannedMinutes: 25 });
  });

  test('with nothing changed it makes no entry', () => {
    const { checklist } = save(complete(newChecklist(), 'pre'), 'pre');
    expect(saveTab(checklist, e400, 'pre', stamp(2))).toEqual({ ok: false, reason: 'nothing_changed' });
  });

  test('a late calibration reopens Save on Pre-flight only', () => {
    const preSaved = save(complete(newChecklist(), 'pre'), 'pre').checklist;
    const bothSaved = save(complete(complete(preSaved, 'payload'), 'post'), 'post').checklist;
    expect(saveTab(bothSaved, e400, 'post', stamp(3))).toEqual({ ok: false, reason: 'nothing_changed' });
  });
});

describe('AC-6.8: unfinished Payload', () => {
  test('warns while any row is unchecked, and Save still works and logs it as unchecked', () => {
    const c = toggleRow(complete(newChecklist(), 'pre'), 'payload.lens_clean');
    expect(warnings(c, e400)).toContain('payload_unfinished');
    expect(
      save(c, 'pre')
        .entry.rows.filter((r) => r.group === 'Payload')
        .map((r) => [r.id, r.checked]),
    ).toEqual([
      ['payload.lens_clean', true],
      ['payload.sd_installed', false],
      ['payload.soak', false],
      ['payload.calibrated', false],
    ]);
  });

  test('stops warning when every row is checked', () => {
    expect(warnings(complete(newChecklist(), 'payload'), e400)).not.toContain('payload_unfinished');
  });

  test('Post-flight entries carry no Payload rows', () => {
    const groups = save(complete(newChecklist(), 'post'), 'post').entry.rows.map((r) => r.group);
    expect(new Set(groups)).toEqual(new Set(['Post-flight']));
  });
});

describe('AC-8.4: Fly warns until Pre-flight is saved', () => {
  const ready = () => complete(newChecklist(), 'pre');

  test('warns before the Save and not after it', () => {
    expect(warnings(newChecklist(), e400)).toContain('pre_flight_not_saved');
    expect(warnings(ready(), e400)).toContain('pre_flight_not_saved');
    expect(warnings(save(ready(), 'pre').checklist, e400)).not.toContain('pre_flight_not_saved');
  });

  test('warns again when Pre-flight changes after its Save', () => {
    const changed = setGeneralNote(save(ready(), 'pre').checklist, 'pre', 'windy');
    expect(warnings(changed, e400)).toContain('pre_flight_not_saved');
  });

  test('stays gone when Pre-flight is saved and then reset', () => {
    expect(warnings(resetTab(save(ready(), 'pre').checklist, 'pre'), e400)).not.toContain('pre_flight_not_saved');
  });

  test('saving Post-flight does not count as saving Pre-flight', () => {
    expect(warnings(save(complete(newChecklist(), 'post'), 'post').checklist, e400)).toContain('pre_flight_not_saved');
  });

  test('Armed can be checked either way', () => {
    expect(row(toggleRow(newChecklist(), 'fly.armed'), 'fly', 'fly.armed')?.checked).toBe(true);
    expect(row(toggleRow(save(ready(), 'pre').checklist, 'fly.armed'), 'fly', 'fly.armed')?.checked).toBe(true);
  });
});

describe('AC-6.9: calibrating after Pre-flight is saved', () => {
  const savedEarly = () => save(complete(newChecklist(), 'pre'), 'pre').checklist;

  test('reminds, keeps Reset allowed, and lets Pre-flight be saved again with the calibration', () => {
    const calibrated = complete(savedEarly(), 'payload');
    expect(warnings(calibrated, e400)).toEqual(['calibration_not_logged', 'flight_times_missing']);
    expect(canReset(calibrated, 'pre')).toBe(true);

    const again = save(calibrated, 'pre', 2);
    expect(again.entry.rows.find((r) => r.id === 'payload.calibrated')?.checked).toBe(true);
    expect(warnings(again.checklist, e400)).toEqual(['flight_times_missing']);
  });

  test('does not remind before the first Save', () => {
    expect(warnings(complete(newChecklist(), 'payload'), e400)).toEqual(['pre_flight_not_saved', 'flight_times_missing']);
  });

  test('clearing Payload after the Save neither reminds nor reopens Save', () => {
    const saved = save(complete(complete(newChecklist(), 'payload'), 'pre'), 'pre').checklist;
    const cleared = resetTab(saved, 'payload');
    expect(warnings(cleared, e400)).toEqual(['payload_unfinished', 'flight_times_missing']);
    expect(saveTab(cleared, e400, 'pre', stamp(2))).toEqual({ ok: false, reason: 'nothing_changed' });
  });
});

test('a row the aircraft does not show is never counted, required or saved', () => {
  const c = toggleRow(complete(newChecklist(), 'pre', m300), 'pre.recovery.flotation');
  expect(tabRows(c, m300, 'pre')).toMatchObject({ done: 21, total: 21 });
  expect(save(c, 'pre', 1, m300).entry.rows.map((r) => r.id)).not.toContain('pre.recovery.flotation');
});

describe('AC-6.2 and AC-6.10: soak and calibration', () => {
  const START = minutesBefore(10);
  const at = (minutes: number, seconds = 0) => START + minutes * MINUTE + seconds * 1000;
  const soaking = () => toggleRow(newChecklist(), 'payload.soak', START);
  const checkedAt = (c: Checklist, id: string, now: number) =>
    tabRows(c, e400, 'payload', now).rows.find((r) => r.id === id)?.checked;

  test('the soak row starts the countdown and checks itself at 10:00', () => {
    expect(soaking().payloadTimes.soakStartAt).toBe(START);
    expect(checkedAt(soaking(), 'payload.soak', at(9, 59))).toBe(false);
    expect(checkedAt(soaking(), 'payload.soak', at(10))).toBe(true);
  });

  test('tapping the soak row again, during or after, changes nothing', () => {
    const c = soaking();
    expect(toggleRow(c, 'payload.soak', at(5))).toBe(c);
    expect(toggleRow(c, 'payload.soak', at(12))).toBe(c);
  });

  test('calibration is refused before a soak and at 9:59, and accepted at 10:00', () => {
    const never = newChecklist();
    expect(toggleRow(never, 'payload.calibrated', at(10))).toBe(never);
    const c = soaking();
    expect(toggleRow(c, 'payload.calibrated', at(9, 59))).toBe(c);
    const calibrated = toggleRow(c, 'payload.calibrated', at(10));
    expect(checkedAt(calibrated, 'payload.calibrated', at(10))).toBe(true);
    expect(calibrated.payloadTimes.calibratedAt).toBe(at(10));
  });

  test('unchecking calibration clears its time, and checking again records a new one', () => {
    const first = toggleRow(soaking(), 'payload.calibrated', at(10));
    const cleared = toggleRow(first, 'payload.calibrated', at(11));
    expect(cleared.payloadTimes).toEqual({ soakStartAt: START, calibratedAt: null });
    expect(toggleRow(cleared, 'payload.calibrated', at(12)).payloadTimes.calibratedAt).toBe(at(12));
  });

  test('AC-4.2: Payload Reset clears the soak and calibration, and leaves the flight times', () => {
    const c = toggleRow(toggleRow(soaking(), 'payload.calibrated', at(10)), 'fly.armed', at(11));
    const reset = resetTab(c, 'payload');
    expect(reset.payloadTimes).toEqual({ soakStartAt: null, calibratedAt: null });
    expect(reset.flightTimes).toEqual(c.flightTimes);
  });
});

describe('AC-6.5 and AC-6.6: Payload times in entries', () => {
  test('a Pre-flight entry carries the soak start, soak end and calibration', () => {
    const c = complete(complete(newChecklist(), 'payload'), 'pre');
    expect(save(c, 'pre').entry.payloadTimes).toEqual({
      soakStartAt: minutesBefore(10),
      soakEndAt: NOW,
      calibratedAt: NOW,
    });
  });

  test('an unfinished soak leaves the end and calibration empty', () => {
    const c = toggleRow(complete(newChecklist(), 'pre'), 'payload.soak', NOW);
    expect(save(c, 'pre').entry.payloadTimes).toEqual({ soakStartAt: NOW, soakEndAt: null, calibratedAt: null });
  });

  test('a Post-flight entry carries none', () => {
    const c = complete(complete(newChecklist(), 'payload'), 'post');
    expect(save(c, 'post').entry.payloadTimes).toBeNull();
  });
});

describe('AC-6.10: Payload finished again after a Save', () => {
  const logged = () => save(complete(complete(newChecklist(), 'payload'), 'pre'), 'pre').checklist;

  test('a new calibration after a Payload Reset brings the reminder back until it is saved', () => {
    const later = NOW + 60 * MINUTE;
    const soaked = toggleRow(resetTab(logged(), 'payload'), 'payload.soak', later);
    const again = toggleRow(soaked, 'payload.calibrated', later + 10 * MINUTE);
    expect(warnings(logged(), e400)).not.toContain('calibration_not_logged');
    expect(warnings(again, e400)).toContain('calibration_not_logged');
    expect(warnings(save(again, 'pre', 80).checklist, e400)).not.toContain('calibration_not_logged');
  });

  test.each([
    ['the soak finishing', (c: Checklist) => toggleRow(c, 'payload.soak', minutesBefore(10))],
    ['the lens check', (c: Checklist) => toggleRow(c, 'payload.lens_clean')],
  ])('%s after a Save lets Pre-flight be saved again', (_name, change) => {
    const saved = save(complete(newChecklist(), 'pre'), 'pre').checklist;
    expect(saveTab(change(saved), e400, 'pre', stamp(2)).ok).toBe(true);
  });

  test('calibrating after a Save that already had the soak lets Pre-flight be saved again', () => {
    const soaked = toggleRow(complete(newChecklist(), 'pre'), 'payload.soak', minutesBefore(10));
    const saved = save(soaked, 'pre').checklist;
    expect(saveTab(toggleRow(saved, 'payload.calibrated'), e400, 'pre', stamp(2)).ok).toBe(true);
  });

  test('a soak still running does not', () => {
    const saved = save(complete(newChecklist(), 'pre'), 'pre').checklist;
    expect(saveTab(toggleRow(saved, 'payload.soak', NOW), e400, 'pre', stamp(2)).ok).toBe(false);
  });
});

describe('AC-8.1 and AC-8.5: Armed and Landed', () => {
  const armed = () => toggleRow(newChecklist(), 'fly.armed', NOW);
  const at = (minutes: number) => NOW + minutes * MINUTE;

  test('Armed records the takeoff and starts the timer', () => {
    expect(armed().flightTimes).toEqual({ takeoffAt: NOW, landingAt: null });
    expect(flightTimer(armed(), at(12))?.elapsedMs).toBe(12 * MINUTE);
    expect(row(armed(), 'fly', 'fly.armed')?.checked).toBe(true);
  });

  test('Landed stops the timer, and a second tap lets it carry on from takeoff', () => {
    const landed = toggleLanded(armed(), at(20));
    expect(landed.flightTimes).toEqual({ takeoffAt: NOW, landingAt: at(20) });
    expect(flightTimer(landed, at(45))?.elapsedMs).toBe(20 * MINUTE);
    expect(flightTimer(toggleLanded(landed, at(21)), at(45))?.elapsedMs).toBe(45 * MINUTE);
  });

  test('Landed before Armed does nothing', () => {
    const c = newChecklist();
    expect(toggleLanded(c, NOW)).toBe(c);
  });

  test.each<[string, (c: Checklist) => Checklist]>([
    ['unchecking Armed', (c) => toggleRow(c, 'fly.armed', at(30))],
    ['Fly Reset', (c) => resetTab(c, 'fly')],
  ])('%s clears both times and leaves the soak', (_name, clear) => {
    const c = toggleLanded(toggleRow(complete(newChecklist(), 'payload'), 'fly.armed', NOW), at(20));
    const cleared = clear(c);
    expect(cleared.flightTimes).toEqual({ takeoffAt: null, landingAt: null });
    expect(flightTimer(cleared, at(31))).toBeNull();
    expect(cleared.payloadTimes).toEqual(c.payloadTimes);
  });
});

describe('AC-8.2: the timer uses the planned time', () => {
  const overAt = (c: Checklist, minutes: number) => flightTimer(c, NOW + minutes * MINUTE)?.overrun;

  test('typed on Pre-flight', () => {
    const c = toggleRow(setPlannedMinutes(newChecklist(), 25), 'fly.armed');
    expect([overAt(c, 25), overAt(c, 26)]).toEqual([false, true]);
  });

  test('from the saved entry when Pre-flight was reset after its Save', () => {
    const reset = resetTab(save(complete(newChecklist(), 'pre'), 'pre').checklist, 'pre');
    expect(overAt(toggleRow(reset, 'fly.armed'), 26)).toBe(true);
  });

  test('ignoring a value that is not whole minutes', () => {
    expect(overAt(toggleRow(setPlannedMinutes(newChecklist(), 12.5), 'fly.armed'), 60)).toBe(false);
  });
});

describe('AC-8.3: flight times in entries', () => {
  const flown = () => toggleLanded(toggleRow(complete(newChecklist(), 'pre'), 'fly.armed', NOW), NOW + 20 * MINUTE);

  test('a Post-flight entry carries takeoff, landing and the planned time', () => {
    expect(save(complete(flown(), 'post'), 'post', 21).entry).toMatchObject({
      flightTimes: { takeoffAt: NOW, landingAt: NOW + 20 * MINUTE },
      plannedMinutes: 25,
    });
  });

  test('a Pre-flight entry carries none', () => {
    expect(save(flown(), 'pre', 21).entry.flightTimes).toBeNull();
  });
});

describe('AC-8.8: ask before erasing a takeoff', () => {
  test('until a Post-flight entry has it', () => {
    expect(hasUnloggedFlightTimes(newChecklist())).toBe(false);
    const flying = toggleRow(complete(newChecklist(), 'pre'), 'fly.armed');
    expect(hasUnloggedFlightTimes(flying)).toBe(true);
    expect(hasUnloggedFlightTimes(save(flying, 'pre').checklist)).toBe(true);
    const logged = save(complete(flying, 'post'), 'post').checklist;
    expect(hasUnloggedFlightTimes(logged)).toBe(false);
    expect(hasUnloggedFlightTimes(resetTab(logged, 'fly'))).toBe(false);
  });

  test('again for a new takeoff after the first was logged and cleared', () => {
    const flying = toggleRow(complete(newChecklist(), 'post'), 'fly.armed');
    const cleared = resetTab(save(flying, 'post').checklist, 'fly');
    expect(hasUnloggedFlightTimes(toggleRow(cleared, 'fly.armed', NOW + 5 * MINUTE))).toBe(true);
  });
});

describe('AC-8.9: a missing or late landing', () => {
  const flying = () => toggleRow(complete(newChecklist(), 'post'), 'fly.armed');
  const landedAt = NOW + 20 * MINUTE;

  test('Post-flight warns without a takeoff or a landing, and still saves', () => {
    expect(warnings(newChecklist(), e400)).toContain('flight_times_missing');
    expect(warnings(flying(), e400)).toContain('flight_times_missing');
    expect(warnings(toggleLanded(flying(), landedAt), e400)).not.toContain('flight_times_missing');
    expect(save(flying(), 'post').entry.flightTimes).toEqual({ takeoffAt: NOW, landingAt: null });
  });

  test('Landed after the Save reminds, and lets Post-flight be saved again with the time', () => {
    const early = save(flying(), 'post').checklist;
    expect(warnings(early, e400)).not.toContain('flight_times_not_logged');
    const late = toggleLanded(early, landedAt);
    expect(warnings(late, e400)).toContain('flight_times_not_logged');
    expect(canReset(late, 'post')).toBe(true);

    const again = save(late, 'post', 21);
    expect(again.entry.flightTimes).toEqual({ takeoffAt: NOW, landingAt: landedAt });
    expect(warnings(again.checklist, e400)).not.toContain('flight_times_not_logged');
    expect(saveTab(again.checklist, e400, 'post', stamp(22))).toEqual({ ok: false, reason: 'nothing_changed' });
  });

  test('a takeoff recorded after Post-flight was saved without one also lets it be saved again', () => {
    const saved = save(complete(newChecklist(), 'post'), 'post').checklist;
    const armed = toggleRow(saved, 'fly.armed');
    expect(warnings(armed, e400)).toContain('flight_times_not_logged');
    expect(saveTab(armed, e400, 'post', stamp(2)).ok).toBe(true);
  });

  test('does not remind before the first Post-flight Save', () => {
    expect(warnings(toggleLanded(flying(), landedAt), e400)).not.toContain('flight_times_not_logged');
  });

  test('clearing the times after the Save neither reminds nor reopens Save', () => {
    const saved = save(toggleLanded(flying(), landedAt), 'post', 21).checklist;
    const cleared = resetTab(saved, 'fly');
    expect(warnings(cleared, e400)).not.toContain('flight_times_not_logged');
    expect(saveTab(cleared, e400, 'post', stamp(22))).toEqual({ ok: false, reason: 'nothing_changed' });
  });
});

test('AC-6.3 and AC-8.1: both timers are right after being stored and read back 20 minutes later', () => {
  const started = toggleRow(toggleRow(setPlannedMinutes(newChecklist(), 15), 'payload.soak'), 'fly.armed');
  const reopened = JSON.parse(JSON.stringify(started)) as Checklist;
  const later = NOW + 20 * MINUTE;
  expect(tabRows(reopened, e400, 'payload', later).rows.find((r) => r.id === 'payload.soak')?.checked).toBe(true);
  expect(flightTimer(reopened, later)).toEqual({ elapsedMs: 20 * MINUTE, overrun: true });
});

test('AC-8.8: a landing tapped after the Post-flight Save also counts as not logged', () => {
  const flying = toggleRow(complete(newChecklist(), 'post'), 'fly.armed');
  const late = toggleLanded(save(flying, 'post').checklist, NOW + 20 * MINUTE);
  expect(hasUnloggedFlightTimes(late)).toBe(true);
  expect(hasUnloggedFlightTimes(save(late, 'post', 21).checklist)).toBe(false);
});

describe('AC-8.10: one takeoff per flight', () => {
  const flown = () => toggleLanded(toggleRow(complete(newChecklist(), 'post'), 'fly.armed'), NOW + 20 * MINUTE);

  test('Armed is refused once a landing is logged and Fly is cleared', () => {
    const cleared = resetTab(save(flown(), 'post', 21).checklist, 'fly');
    expect(needsNewFlight(cleared)).toBe(true);
    expect(toggleRow(cleared, 'fly.armed', NOW + 30 * MINUTE)).toBe(cleared);
  });

  test('Armed can still be unchecked, and re-armed before a landing is logged', () => {
    const logged = save(flown(), 'post', 21).checklist;
    expect(toggleRow(logged, 'fly.armed').flightTimes.takeoffAt).toBeNull();
    const aborted = resetTab(save(toggleRow(complete(newChecklist(), 'post'), 'fly.armed'), 'post').checklist, 'fly');
    expect(needsNewFlight(aborted)).toBe(false);
    expect(toggleRow(aborted, 'fly.armed').flightTimes.takeoffAt).toBe(NOW);
  });
});

test('an entry records the aircraft and build profile names', () => {
  const profile = { name: 'Hex v2', code: 'HEXV', gear: {} };
  const hex: Aircraft = { vehicle: vehicles.custom, profile };
  expect(save(complete(newChecklist(), 'post'), 'post').entry).toMatchObject({ aircraft: 'Event 38 E400', buildProfile: null });
  expect(save(complete(newChecklist(), 'post', hex), 'post', 1, hex).entry).toMatchObject({
    aircraft: 'Custom multirotor',
    buildProfile: 'Hex v2',
  });
});
