import { catalog } from '../catalog';
import type { BuildProfile, ChecklistTab, GearKey, Vehicle } from '../types';
import { toggleableGear, visibleItems } from '../visibleItems';
import fixture from './fixtures/vehicles.json';

const ids = (vehicle: Vehicle, tab: ChecklistTab, profile?: BuildProfile) =>
  visibleItems(catalog, vehicle, tab, profile).map((item) => item.id);
const build = (gear: BuildProfile['gear']): BuildProfile => ({ name: 'Hex v2', code: 'HEXV', gear });

const m300 = { id: 'm300', ...fixture.m300 } as Vehicle;
const striverMini = { id: 'striver_mini', ...fixture.striver_mini } as Vehicle;
const e400 = { id: 'e400', ...fixture.e400 } as Vehicle;
const custom = { id: 'custom', ...fixture.custom } as Vehicle;

const customAlwaysOn = [
  'pre.airframe.props',
  'pre.airframe.motors',
  'pre.airframe.airframe',
  'pre.power.packs_installed',
  'pre.power.packs_charged',
  'pre.power.packs_condition',
  'pre.power.esc_tone',
  'pre.recovery.seals',
  'pre.recovery.flotation',
  'pre.links.remote_id',
  'pre.links.beacon',
  'pre.nav.gps',
  'pre.nav.barometer',
  'pre.nav.gps_loss_action',
  'pre.health.gyro',
  'pre.health.accel',
  'pre.health.compass',
  'pre.health.firmware',
  'pre.plan.plan_loaded',
  'pre.plan.pad_deployed',
  'pre.plan.planned_min',
];

describe('AC-5.1: each vehicle shows exactly its matrix items', () => {
  test('M300 pre-flight', () => {
    expect(ids(m300, 'pre')).toEqual([
      'pre.airframe.props',
      'pre.airframe.motors',
      'pre.airframe.airframe',
      'pre.power.packs_installed',
      'pre.power.packs_charged',
      'pre.power.packs_condition',
      'pre.power.esc_tone',
      'pre.power.tb60',
      'pre.links.dji_controller',
      'pre.links.remote_id',
      'pre.links.airsense',
      'pre.links.live_camera',
      'pre.nav.gps',
      'pre.nav.rtk_dji',
      'pre.nav.barometer',
      'pre.health.dji_check',
      'pre.health.vision_clean',
      'pre.health.firmware_dji',
      'pre.plan.plan_loaded',
      'pre.plan.pad_deployed',
      'pre.plan.planned_min',
    ]);
  });

  test('Striver Mini pre-flight', () => {
    expect(ids(striverMini, 'pre')).toEqual([
      'pre.airframe.props',
      'pre.airframe.motors',
      'pre.airframe.airframe',
      'pre.airframe.control_surfaces',
      'pre.power.packs_installed',
      'pre.power.packs_charged',
      'pre.power.packs_condition',
      'pre.power.esc_tone',
      'pre.recovery.seals',
      'pre.recovery.flotation',
      'pre.links.remote_id',
      'pre.links.adsb_out',
      'pre.links.beacon',
      'pre.links.rfd',
      'pre.links.elrs',
      'pre.nav.gps',
      'pre.nav.barometer',
      'pre.nav.gps_loss_action',
      'pre.health.gyro',
      'pre.health.accel',
      'pre.health.compass',
      'pre.health.firmware',
      'pre.plan.plan_loaded',
      'pre.plan.pad_deployed',
      'pre.plan.planned_min',
    ]);
  });

  test('E400 pre-flight', () => {
    expect(ids(e400, 'pre')).toEqual([
      'pre.airframe.props',
      'pre.airframe.motors',
      'pre.airframe.airframe',
      'pre.airframe.control_surfaces',
      'pre.power.packs_installed',
      'pre.power.packs_charged',
      'pre.power.packs_condition',
      'pre.power.esc_tone',
      'pre.recovery.seals',
      'pre.recovery.flotation',
      'pre.links.e400_command',
      'pre.links.remote_id',
      'pre.links.adsb_out',
      'pre.links.beacon',
      'pre.links.payload_control',
      'pre.links.live_camera',
      'pre.nav.gps',
      'pre.nav.barometer',
      'pre.nav.gps_loss_action',
      'pre.health.e400_check',
      'pre.health.firmware_e400',
      'pre.plan.plan_loaded',
      'pre.plan.pad_deployed',
      'pre.plan.planned_min',
    ]);
  });

  test.each([m300, striverMini, e400, custom])('$name shows the same Payload, Fly and Post-flight rows', (vehicle) => {
    expect(ids(vehicle, 'payload')).toEqual([
      'payload.lens_clean',
      'payload.sd_installed',
      'payload.soak',
      'payload.calibrated',
    ]);
    expect(ids(vehicle, 'fly')).toEqual(['fly.armed']);
    expect(ids(vehicle, 'post')).toEqual(['post.disarmed', 'post.inspected', 'post.cleaned', 'post.packed']);
  });
});

describe('AC-5.2: a build profile shows the always-on rows plus the gear toggled on', () => {
  test('every toggle off shows only the always-on rows', () => {
    expect(ids(custom, 'pre', build({}))).toEqual(customAlwaysOn);
  });

  test.each<[GearKey, string]>([
    ['rfd', 'pre.links.rfd'],
    ['elrs', 'pre.links.elrs'],
    ['adsbOut', 'pre.links.adsb_out'],
    ['rtk', 'pre.nav.rtk'],
    ['payloadControl', 'pre.links.payload_control'],
    ['liveCamera', 'pre.links.live_camera'],
  ])('turning on %s adds only its own row', (key, rowId) => {
    const shown = ids(custom, 'pre', build({ [key]: true }));
    expect(shown).toContain(rowId);
    expect(shown.filter((id) => id !== rowId)).toEqual(customAlwaysOn);
  });

  test('a profile cannot hide an always-on row or add gear the vehicle never carries', () => {
    expect(ids(custom, 'pre', build({ flotation: false, recoveryBeacon: false, tb60: true, airsense: true }))).toEqual(
      customAlwaysOn,
    );
  });

  test('an unknown key in an old profile is ignored', () => {
    const old = { name: 'Old', code: 'OLDX', gear: { retiredGear: true } } as unknown as BuildProfile;
    expect(ids(custom, 'pre', old)).toEqual(customAlwaysOn);
  });
});

describe('AC-5.11: only optional gear can be toggled', () => {
  test('the custom multirotor offers exactly six toggles', () => {
    expect([...toggleableGear(custom)].sort()).toEqual(['adsbOut', 'elrs', 'liveCamera', 'payloadControl', 'rfd', 'rtk']);
  });
});

describe('AC-9.1: a config edit changes the rows with no code change', () => {
  test('turning off ADS-B out for the E400 removes that row and nothing else', () => {
    const before = ids(e400, 'pre');
    const edited: Vehicle = { ...e400, gear: { ...e400.gear, adsbOut: false } };
    expect(before).toContain('pre.links.adsb_out');
    expect(ids(edited, 'pre')).toEqual(before.filter((id) => id !== 'pre.links.adsb_out'));
  });
});

test('catalog IDs are unique', () => {
  const all = catalog.map((item) => item.id);
  expect(all.filter((id, i) => all.indexOf(id) !== i)).toEqual([]);
});
