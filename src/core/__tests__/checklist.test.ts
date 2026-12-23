import {
  canReset,
  newChecklist,
  resetTab,
  saveTab,
  setFlyingAgain,
  setGeneralNote,
  setNote,
  setPlannedMinutes,
  tabRows,
  toggleRow,
  warnings,
} from '../checklist';
import type { Aircraft, Checklist, ChecklistTab, Entry, LogTab, SaveStamp } from '../types';
import { parseVehicles } from '../vehicles';
import fixture from './fixtures/vehicles.json';

const vehicles = parseVehicles(fixture);
const m300: Aircraft = { vehicle: vehicles.m300 };
const e400: Aircraft = { vehicle: vehicles.e400 };

const stamp = (n: number): SaveStamp => ({
  entryId: `entry-${n}`,
  flightId: 'E400-261222-01',
  savedAt: `2026-12-22T09:0${n}:00-08:00`,
});

/** Checks every row the aircraft shows on a tab, and types in a planned time on Pre-flight. */
const complete = (checklist: Checklist, tab: ChecklistTab, aircraft = e400): Checklist => {
  const done = tabRows(checklist, aircraft, tab).rows.reduce((c, row) => (row.checked ? c : toggleRow(c, row.id)), checklist);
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
      savedAt: '2026-12-22T09:02:00-08:00',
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
    expect(warnings(calibrated, e400)).toEqual(['calibration_not_logged']);
    expect(canReset(calibrated, 'pre')).toBe(true);

    const again = save(calibrated, 'pre', 2);
    expect(again.entry.rows.find((r) => r.id === 'payload.calibrated')?.checked).toBe(true);
    expect(warnings(again.checklist, e400)).toEqual([]);
  });

  test('does not remind before the first Save', () => {
    expect(warnings(complete(newChecklist(), 'payload'), e400)).toEqual(['pre_flight_not_saved']);
  });

  test('clearing Payload after the Save neither reminds nor reopens Save', () => {
    const saved = save(complete(complete(newChecklist(), 'payload'), 'pre'), 'pre').checklist;
    const cleared = resetTab(saved, 'payload');
    expect(warnings(cleared, e400)).toEqual(['payload_unfinished']);
    expect(saveTab(cleared, e400, 'pre', stamp(2))).toEqual({ ok: false, reason: 'nothing_changed' });
  });
});

test('a row the aircraft does not show is never counted, required or saved', () => {
  const c = toggleRow(complete(newChecklist(), 'pre', m300), 'pre.recovery.flotation');
  expect(tabRows(c, m300, 'pre')).toMatchObject({ done: 21, total: 21 });
  expect(save(c, 'pre', 1, m300).entry.rows.map((r) => r.id)).not.toContain('pre.recovery.flotation');
});
