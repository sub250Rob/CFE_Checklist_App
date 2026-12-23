import type { BuildProfile } from '../types';
import { profileProblem, suggestCode } from '../profiles';
import { parseVehicles } from '../vehicles';
import fixture from './fixtures/vehicles.json';

const vehicles = parseVehicles(fixture);

test.each([
  ['Hex v2', 'HEXV'],
  ['X-8 long', 'X8LO'],
  ['Hex', 'HEX'],
  ['  ', ''],
])('the suggested code for "%s" is "%s"', (name, code) => {
  expect(suggestCode(name)).toBe(code);
});

describe('AC-5.7: a profile needs a free 4-character code', () => {
  const hexV2: BuildProfile = { name: 'Hex v2', code: 'HEXV', gear: {} };
  const problem = (code: string) => profileProblem({ name: 'Hex v3', code, gear: {} }, [hexV2], vehicles);

  test.each([
    ['HEXV', /HEXV.*Hex v2/],
    ['M300', /M300.*DJI M300/],
    ['STRV', /STRV.*Striver Mini/],
    ['E400', /E400.*Event 38 E400/],
    ['HEX', /4 capital letters or digits/],
    ['HEXV3', /4 capital letters or digits/],
    ['hex3', /4 capital letters or digits/],
    ['HE-3', /4 capital letters or digits/],
  ])('%s is refused with the reason', (code, reason) => {
    expect(problem(code)).toMatch(reason);
  });

  test('a free code is accepted', () => {
    expect(problem('HEX3')).toBeNull();
  });
});

test('a profile needs a name that no other has, ignoring capitals and outer spaces', () => {
  const others = [{ name: 'Hex v2', code: 'HEXV', gear: {} }];
  const problem = (name: string) => profileProblem({ name, code: 'HEX3', gear: {} }, others, vehicles);
  expect(problem('  ')).toMatch(/name/);
  expect(problem(' HEX V2 ')).toMatch(/already/);
  expect(problem('Hex v3')).toBeNull();
});
