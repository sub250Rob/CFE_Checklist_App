import { chooseAircraft, currentAircraft, newAppState, save, tapRow } from '../appState';
import { setNote, tabRows } from '../checklist';
import { lineUp, sheetRows } from '../sheetRows';
import type { Entry } from '../types';
import { parseVehicles } from '../vehicles';
import fixture from './fixtures/vehicles.json';

// The tests run in California time (jest.timezone.js).
const at = (iso: string) => Date.parse(iso);

const pre: Entry = {
  entryId: 'entry-1',
  flightId: 'HEXV-261222-01',
  savedAt: at('2026-12-22T17:30:05Z'),
  phase: 'pre',
  aircraft: 'Custom multirotor',
  buildProfile: 'Hex v2',
  rows: [
    { id: 'payload.lens_clean', group: 'Payload', label: 'Lens clean', checked: true, note: '' },
    { id: 'payload.sd_installed', group: 'Payload', label: 'SD card installed', checked: false, note: '' },
    { id: 'payload.soak', group: 'Payload', label: 'Soak', checked: true, note: '' },
    { id: 'payload.calibrated', group: 'Payload', label: 'Calibrated', checked: true, note: '' },
    { id: 'pre.airframe.props', group: 'Airframe', label: 'Props OK', checked: true, note: '' },
    { id: 'pre.nav.rtk', group: 'Navigation', label: 'RTK connected', checked: false, note: 'no RTK' },
    { id: 'pre.nav.gps', group: 'Navigation', label: 'GPS ready', checked: false, note: '=22 sats' },
  ],
  generalNote: 'windy',
  plannedMinutes: 25,
  payloadTimes: {
    soakStartAt: at('2026-12-22T17:00:00Z'),
    soakEndAt: at('2026-12-22T17:10:00Z'),
    calibratedAt: at('2026-12-22T17:12:30Z'),
  },
  flightTimes: null,
};

const post: Entry = {
  ...pre,
  entryId: 'entry-2',
  phase: 'post',
  buildProfile: null,
  rows: [{ id: 'post.disarm', group: 'Post-flight', label: 'Disarm confirmed', checked: true, note: '' }],
  generalNote: '',
  payloadTimes: null,
  flightTimes: { takeoffAt: at('2026-12-22T18:00:00Z'), landingAt: at('2026-12-22T18:24:34Z') },
};

test('D23: a Pre-flight entry gives one Inspections row, with counts that leave out Payload', () => {
  expect(sheetRows(pre).inspection).toEqual({
    entry_id: 'entry-1',
    flight_id: 'HEXV-261222-01',
    saved_at: '2026-12-22T09:30:05TZ-8:00',
    aircraft: 'Custom multirotor',
    build_profile: 'Hex v2',
    phase: 'pre',
    checked: 1,
    total: 3,
    unchecked_items: 'RTK connected: no RTK\nGPS ready: =22 sats',
    general_notes: 'windy',
    lens_clean: 'yes',
    sd_installed: 'no',
    soak_start_at: '2026-12-22T09:00:00TZ-8:00',
    soak_end_at: '2026-12-22T09:10:00TZ-8:00',
    calibrated_at: '2026-12-22T09:12:30TZ-8:00',
    planned_min: 25,
    actual_min: null,
    takeoff_at: null,
    landing_at: null,
  });
});

test('AC-6.6 and AC-8.3: a Post-flight entry has flight times and nothing from Payload', () => {
  expect(sheetRows(post).inspection).toMatchObject({
    phase: 'post',
    build_profile: null,
    checked: 1,
    total: 1,
    unchecked_items: '',
    lens_clean: null,
    sd_installed: null,
    soak_start_at: null,
    soak_end_at: null,
    calibrated_at: null,
    planned_min: 25,
    actual_min: 24.6,
    takeoff_at: '2026-12-22T10:00:00TZ-8:00',
    landing_at: '2026-12-22T10:24:34TZ-8:00',
  });
});

test.each([
  ['takeoff', { takeoffAt: null, landingAt: at('2026-12-22T18:24:34Z') }],
  ['landing', { takeoffAt: at('2026-12-22T18:00:00Z'), landingAt: null }],
])('actual_min is empty when %s is missing', (_name, flightTimes) => {
  expect(sheetRows({ ...post, flightTimes }).inspection.actual_min).toBeNull();
});

describe('times carry the offset of the phone', () => {
  const savedAt = (iso: string) => sheetRows({ ...pre, savedAt: at(iso) }).inspection.saved_at;
  afterEach(() => jest.restoreAllMocks());

  test('in summer, and across midnight', () => {
    expect(savedAt('2026-07-04T17:30:05Z')).toBe('2026-07-04T10:30:05TZ-7:00');
    expect(savedAt('2026-12-23T01:00:00Z')).toBe('2026-12-22T17:00:00TZ-8:00');
  });

  test('west of Greenwich, with a two-digit hour', () => {
    jest.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(600);
    expect(savedAt('2026-12-22T17:30:05Z')).toBe('2026-12-22T07:30:05TZ-10:00');
  });

  test('east of Greenwich, with a half hour', () => {
    jest.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(-330);
    expect(savedAt('2026-12-22T17:30:05Z')).toBe('2026-12-22T23:00:05TZ+5:30');
  });
});

describe('the Items rows', () => {
  test('are one per checklist row, with Payload under its own group', () => {
    const { items } = sheetRows(pre);
    expect(items).toHaveLength(7);
    expect(items[1]).toEqual({
      entry_id: 'entry-1',
      flight_id: 'HEXV-261222-01',
      item_id: 'payload.sd_installed',
      group: 'Payload',
      label: 'SD card installed',
      status: 'unchecked',
      note: '',
    });
    expect(items[4]).toMatchObject({ item_id: 'pre.airframe.props', group: 'Airframe', status: 'checked' });
    expect(items[5]).toMatchObject({ item_id: 'pre.nav.rtk', status: 'unchecked', note: 'no RTK' });
    expect(sheetRows(post).items.map((row) => row.group)).toEqual(['Post-flight']);
  });

  test('AC-10.5: an entry saved before a relabel keeps its old label under the same ID', () => {
    const e400 = chooseAircraft(newAppState(), parseVehicles(fixture).e400);
    const label = tabRows(e400.checklist, currentAircraft(e400)!, 'pre', 0).rows.find((r) => r.id === 'pre.airframe.props')?.label;
    expect(label).not.toBe('Props OK');
    expect(sheetRows(pre).items[4]).toMatchObject({ item_id: 'pre.airframe.props', label: 'Props OK' });
  });
});

describe('lining a row up with the headers of the Sheet', () => {
  const row = { entry_id: 'A', checked: 3, note: null };

  test('added and moved columns still get the right values', () => {
    expect(lineUp(['checked', 'my column', 'note', 'entry_id'], row)).toEqual({ ok: true, cells: [3, null, null, 'A'] });
  });
});

test('missing headers are named', () => {
  expect(lineUp(['note'], { entry_id: 'A', checked: 3, note: null })).toEqual({ ok: false, missing: ['entry_id', 'checked'] });
});

test('AC-6.5: a real E400 Save during the soak leaves the soak end and calibration empty', () => {
  const now = at('2026-12-22T17:00:00Z');
  let state = tapRow(tapRow(chooseAircraft(newAppState(), parseVehicles(fixture).e400), 'payload.soak', now), 'payload.lens_clean', now);
  for (const { id } of tabRows(state.checklist, currentAircraft(state)!, 'pre', now).rows) {
    state = { ...state, checklist: setNote(state.checklist, id, 'later') };
  }
  const saved = save(state, 'pre', 'entry-3', now + 5 * 60_000);
  if (!saved.ok) throw new Error(JSON.stringify(saved));
  const { inspection, items } = sheetRows(saved.entry);
  expect(inspection).toMatchObject({
    flight_id: 'E400-261222-01',
    checked: 0,
    total: 24,
    lens_clean: 'yes',
    sd_installed: 'no',
    soak_start_at: '2026-12-22T09:00:00TZ-8:00',
    soak_end_at: null,
    calibrated_at: null,
  });
  expect(items).toHaveLength(28);
});
