import {
  changeProfile,
  chooseAircraft,
  createProfile,
  currentAircraft,
  currentFlightId,
  mustAskFirst,
  newAppState,
  newFlight,
  save,
  tapRow,
} from '../appState';
import { setFlyingAgain, setGeneralNote, setPlannedMinutes, tabRows, toggleLanded, warnings } from '../checklist';
import type { AppState, BuildProfile, Checklist, ChecklistTab, Entry, LogTab } from '../types';
import { parseVehicles } from '../vehicles';
import fixture from './fixtures/vehicles.json';

const vehicles = parseVehicles(fixture);
const { m300, e400, custom } = vehicles;
const MINUTE = 60_000;
/** A local time on the phone, on 22 December 2026 unless another day is given. */
const local = (hour: number, minute = 0, day = 22) => new Date(2026, 11, day, hour, minute).getTime();
const NOW = local(9);

const start = (vehicle = e400) => chooseAircraft(newAppState(), vehicle);
const edit = (state: AppState, change: (c: Checklist) => Checklist): AppState => ({
  ...state,
  checklist: change(state.checklist),
});
const rows = (state: AppState, tab: ChecklistTab, now = NOW) => {
  const aircraft = currentAircraft(state);
  if (!aircraft) throw new Error('expected an aircraft to be chosen');
  return tabRows(state.checklist, aircraft, tab, now).rows;
};
/** Checks every row on a tab, with the soak started 10 minutes earlier. */
const complete = (state: AppState, tab: ChecklistTab, now = NOW): AppState => {
  const done = rows(state, tab, now).reduce(
    (s, row) => (row.checked ? s : tapRow(s, row.id, row.id === 'payload.soak' ? now - 10 * MINUTE : now)),
    state,
  );
  return tab === 'pre' ? edit(done, (c) => setPlannedMinutes(c, 25)) : done;
};
const saved = (state: AppState, tab: LogTab, now = NOW): { state: AppState; entry: Entry } => {
  const result = save(complete(state, tab, now), tab, `${tab}-${now}`, now);
  if (!result.ok) throw new Error(`expected a Save, got ${JSON.stringify(result)}`);
  return result;
};

describe('choosing an aircraft', () => {
  test('nothing is chosen at first launch', () => {
    expect(currentAircraft(newAppState())).toBeNull();
    expect(currentFlightId(newAppState(), NOW)).toBeNull();
  });

  test('shows a preview of the flight ID', () => {
    expect(currentAircraft(start())?.vehicle.id).toBe('e400');
    expect(currentFlightId(start(), NOW)).toBe('E400-261222-01');
  });

  test('choosing the same aircraft again does nothing', () => {
    const state = complete(start(), 'pre');
    expect(chooseAircraft(state, e400)).toBe(state);
  });

  test('switching clears the flight and leaves Payload', () => {
    const state = complete(complete(start(), 'payload'), 'pre');
    const switched = chooseAircraft(state, m300);
    expect(rows(switched, 'pre').some((r) => r.checked)).toBe(false);
    expect(switched.checklist.payloadTimes).toEqual(state.checklist.payloadTimes);
    expect(rows(switched, 'payload').every((r) => r.checked)).toBe(true);
  });
});

describe('AC-5.4, AC-5.10 and AC-5.12: when an ID is used up', () => {
  test('both entries of a flight carry the same ID, even past midnight', () => {
    const pre = saved(start(), 'pre', local(23, 40));
    const armed = tapRow(pre.state, 'fly.armed', local(23, 50));
    const post = saved(armed, 'post', local(0, 20, 23));
    expect([pre.entry.flightId, post.entry.flightId]).toEqual(['E400-261222-01', 'E400-261222-01']);
    expect(currentFlightId(post.state, local(0, 30, 23))).toBe('E400-261222-01');
    expect(pre.entry).toMatchObject({ entryId: `pre-${local(23, 40)}`, savedAt: local(23, 40) });
  });

  test('a mis-tap leaves the number free, and a Save uses it up', () => {
    const back = chooseAircraft(chooseAircraft(start(), m300), e400);
    expect(currentFlightId(back, NOW)).toBe('E400-261222-01');
    const next = newFlight(saved(back, 'pre').state);
    expect(currentFlightId(next, NOW)).toBe('E400-261222-02');
    expect(currentFlightId(chooseAircraft(next, m300), NOW)).toBe('M300-261222-01');
  });

  test('a refused Save leaves the number free and says which rows are open', () => {
    const state = start();
    expect(save(state, 'post', 'x', NOW)).toMatchObject({ ok: false, reason: 'rows_incomplete' });
    expect(currentFlightId(newFlight(state), NOW)).toBe('E400-261222-01');
  });

  test('Armed uses it up, and an aborted start keeps the same ID', () => {
    const armed = tapRow(start(), 'fly.armed', NOW);
    expect(currentFlightId(newFlight(armed), NOW)).toBe('E400-261222-02');
    const aborted = tapRow(armed, 'fly.armed', NOW + MINUTE);
    expect(currentFlightId(aborted, NOW)).toBe('E400-261222-01');
    expect(currentFlightId(tapRow(aborted, 'fly.armed', NOW + 2 * MINUTE), NOW)).toBe('E400-261222-01');
  });

  test('other taps do not use it up', () => {
    expect(currentFlightId(newFlight(tapRow(start(), 'post.disarmed', NOW)), NOW)).toBe('E400-261222-01');
  });

  test('D18: a flight opened in the evening and first used in the morning gets the morning date', () => {
    const evening = newFlight(saved(start(), 'pre', local(21)).state);
    expect(currentFlightId(evening, local(21))).toBe('E400-261222-02');
    expect(saved(evening, 'pre', local(7, 0, 23)).entry.flightId).toBe('E400-261223-01');
  });

  test('saving or arming with no aircraft chosen fails loudly', () => {
    expect(() => save(newAppState(), 'pre', 'x', NOW)).toThrow(/aircraft/);
    expect(() => tapRow(newAppState(), 'fly.armed', NOW)).toThrow(/aircraft/);
  });
});

describe('AC-5.8, AC-6.7 and AC-8.7: New flight', () => {
  const flown = () => {
    const pre = saved(complete(start(), 'payload'), 'pre').state;
    const landed = edit(tapRow(pre, 'fly.armed', NOW), (c) => setFlyingAgain(toggleLanded(c, NOW + 20 * MINUTE), true));
    return saved(landed, 'post', NOW + 25 * MINUTE).state;
  };

  test('keeps the aircraft and Payload, and clears the other three tabs', () => {
    const before = flown();
    const after = newFlight(before);
    expect(currentAircraft(after)?.vehicle.id).toBe('e400');
    expect(rows(after, 'payload')).toEqual(rows(before, 'payload'));
    expect((['pre', 'fly', 'post'] as const).flatMap((tab) => rows(after, tab)).some((r) => r.checked)).toBe(false);
    expect(after.checklist.flightTimes).toEqual({ takeoffAt: null, landingAt: null });
    expect(after.checklist.tabs.post.flyingAgain).toBe(false);
  });

  test('the next Pre-flight entry repeats the calibration times, even the next day', () => {
    const times = saved(newFlight(flown()), 'pre', local(9, 0, 23)).entry.payloadTimes;
    expect(times).toEqual({ soakStartAt: NOW - 10 * MINUTE, soakEndAt: NOW, calibratedAt: NOW });
  });

  test('brings back the Fly warning and lets Armed be checked again', () => {
    const after = newFlight(flown());
    expect(warnings(after.checklist, { vehicle: e400 }, NOW)).toContain('pre_flight_not_saved');
    expect(tapRow(after, 'fly.armed', NOW + 60 * MINUTE).checklist.flightTimes.takeoffAt).toBe(NOW + 60 * MINUTE);
  });
});

describe('AC-5.9: ask before losing something', () => {
  const preSaved = () => saved(start(), 'pre').state;
  const flying = () => tapRow(preSaved(), 'fly.armed', NOW);
  const landing = (state: AppState) => edit(state, (c) => toggleLanded(c, NOW + 20 * MINUTE));

  test.each<[string, () => AppState]>([
    ['an unsaved Pre-flight change', () => edit(preSaved(), (c) => setGeneralNote(c, 'pre', 'windy'))],
    ['an unsaved Post-flight change', () => tapRow(preSaved(), 'post.disarmed', NOW)],
    ['a takeoff that is not logged', flying],
    ['a landing that is not logged', () => landing(saved(flying(), 'post').state)],
  ])('asks with %s', (_name, state) => {
    expect(mustAskFirst(state())).toBe(true);
  });

  test.each<[string, () => AppState]>([
    ['nothing done yet', () => start()],
    ['everything saved', () => saved(landing(flying()), 'post', NOW + 25 * MINUTE).state],
    ['only the calibration not logged', () => complete(preSaved(), 'payload')],
  ])('does not ask with %s', (_name, state) => {
    expect(mustAskFirst(state())).toBe(false);
  });
});

describe('AC-5.7 and AC-5.13: build profiles', () => {
  const hexV2: BuildProfile = { name: 'Hex v2', code: 'HEXV', gear: { rfd: true } };
  const hexV3: BuildProfile = { name: 'Hex v3', code: 'HEX3', gear: {} };
  const must = (result: ReturnType<typeof createProfile>): AppState => {
    if (!result.ok) throw new Error(result.problem);
    return result.state;
  };
  const withBoth = () => must(createProfile(must(createProfile(newAppState(), vehicles, hexV2)), vehicles, hexV3));
  const flyingV2 = () => chooseAircraft(withBoth(), custom, 'HEXV');
  const shown = (state: AppState) => rows(state, 'pre').map((r) => r.id);

  test('a taken code is refused and nothing is added; a free one is accepted', () => {
    expect(createProfile(withBoth(), vehicles, { ...hexV2, name: 'Hex v4' })).toEqual({
      ok: false,
      problem: 'The code HEXV is already used by Hex v2.',
    });
    expect(withBoth().profiles).toEqual([hexV2, hexV3]);
  });

  test('a chosen profile gives the rows and the ID, and each profile counts from 01', () => {
    expect(shown(flyingV2())).toContain('pre.links.rfd');
    const next = newFlight(saved(flyingV2(), 'pre').state);
    expect(currentFlightId(next, NOW)).toBe('HEXV-261222-02');
    expect(currentFlightId(chooseAircraft(next, custom, 'HEX3'), NOW)).toBe('HEX3-261222-01');
  });

  test('the custom multirotor cannot be chosen without one of the profiles', () => {
    expect(() => chooseAircraft(withBoth(), custom)).toThrow(/profile/);
    expect(() => chooseAircraft(withBoth(), custom, 'NOPE')).toThrow(/profile/);
  });

  test('changing the gear updates the rows and keeps the flight going', () => {
    const state = tapRow(flyingV2(), 'pre.airframe.props', NOW);
    const changed = must(changeProfile(state, vehicles, 'HEXV', { ...hexV2, gear: { elrs: true } }));
    expect(shown(changed)).toContain('pre.links.elrs');
    expect(shown(changed)).not.toContain('pre.links.rfd');
    expect(rows(changed, 'pre').find((r) => r.id === 'pre.airframe.props')?.checked).toBe(true);
  });

  test('the code can change before its first use, and the chosen aircraft follows it', () => {
    const changed = must(changeProfile(flyingV2(), vehicles, 'HEXV', { ...hexV2, code: 'HEX2' }));
    expect(currentFlightId(changed, NOW)).toBe('HEX2-261222-01');
    expect(changed.profiles.map((p) => p.code)).toEqual(['HEX2', 'HEX3']);
  });

  test('changing another profile leaves the chosen one alone', () => {
    const changed = must(changeProfile(flyingV2(), vehicles, 'HEX3', { ...hexV3, code: 'HEX4' }));
    expect(currentFlightId(changed, NOW)).toBe('HEXV-261222-01');
  });

  test('the code is fixed after its first use, but the name and gear are not', () => {
    const { state, entry } = saved(flyingV2(), 'pre');
    const refused = changeProfile(state, vehicles, 'HEXV', { ...hexV2, code: 'HEX2' });
    expect(refused).toEqual({ ok: false, problem: expect.stringMatching(/HEXV.*flight/) });
    const renamed = must(changeProfile(state, vehicles, 'HEXV', { ...hexV2, name: 'Old hex' }));
    expect(currentAircraft(renamed)?.profile?.name).toBe('Old hex');
    expect(entry.buildProfile).toBe('Hex v2');
  });

  test('a change that clashes with another profile is refused, but keeping its own name and code is not', () => {
    expect(changeProfile(withBoth(), vehicles, 'HEXV', { ...hexV2, name: 'hex V3' }).ok).toBe(false);
    expect(changeProfile(withBoth(), vehicles, 'HEXV', hexV2).ok).toBe(true);
  });
});
