import realConfig from '../../../config/vehicles.json';
import { parseVehicles } from '../vehicles';
import fixture from './fixtures/vehicles.json';

type RawVehicle = { name?: unknown; code?: unknown; gear?: Record<string, unknown> };
type RawConfig = Record<string, RawVehicle>;

/** A copy of the fixture with one thing broken. */
const broken = (edit: (config: RawConfig) => void): RawConfig => {
  const config = JSON.parse(JSON.stringify(fixture)) as RawConfig;
  edit(config);
  return config;
};

test('the real config/vehicles.json parses, with each vehicle knowing its id and code', () => {
  const vehicles = parseVehicles(realConfig);
  expect(Object.values(vehicles).map((v) => [v.id, v.name, v.code])).toEqual([
    ['m300', 'DJI M300', 'M300'],
    ['striver_mini', 'Striver Mini', 'STRV'],
    ['e400', 'Event 38 E400', 'E400'],
    ['custom', 'Custom multirotor', null],
  ]);
  expect(vehicles.e400.gear.adsbOut).toBe(true);
  expect(vehicles.custom.gear.rtk).toBe('toggle');
});

describe('AC-9.2: a bad vehicles file fails loudly, naming the problem', () => {
  test.each<[string, unknown, RegExp]>([
    ['missing file', undefined, /vehicles\.json.*missing or not an object/],
    ['missing vehicle', broken((c) => delete c.e400), /e400.*missing/],
    ['missing name', broken((c) => delete c.m300.name), /m300.*name/],
    ['missing gear list', broken((c) => delete c.m300.gear), /m300.*gear/],
    ['missing gear key', broken((c) => delete c.e400.gear!.adsbOut), /e400.*adsbOut.*missing/],
    ['misspelled gear key', broken((c) => (c.e400.gear!.adsbOt = true)), /e400.*adsbOt.*not a known/],
    ['gear value that is not true, false or toggle', broken((c) => (c.e400.gear!.adsbOut = 'yes')), /e400.*adsbOut.*yes/],
    ['toggle on a vehicle with no build profile', broken((c) => (c.m300.gear!.rtk = 'toggle')), /m300.*rtk.*custom/],
    ['code that is too short', broken((c) => (c.striver_mini.code = 'STR')), /striver_mini.*code.*STR/],
    ['code that is too long', broken((c) => (c.striver_mini.code = 'STRVR')), /striver_mini.*code.*STRVR/],
    ['code in lowercase', broken((c) => (c.striver_mini.code = 'strv')), /striver_mini.*code.*strv/],
    ['blank name', broken((c) => (c.m300.name = ' ')), /m300.*name/],
    ['a list instead of an object', [], /vehicles\.json.*not an object/],
    ['an empty (null) file', null, /vehicles\.json.*not an object/],
    ['code on the custom multirotor', broken((c) => (c.custom.code = 'CUST')), /custom.*code.*null/],
    ['two vehicles with the same code', broken((c) => (c.e400.code = 'M300')), /e400.*M300.*m300/],
  ])('%s', (_name, config, message) => {
    expect(() => parseVehicles(config)).toThrow(message);
  });
});
