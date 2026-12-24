import { isCodeUsed, nextFlightId, raiseLastNumbers } from '../flightId';

/** A local time on the phone, so these tests hold in any time zone. */
const local = (year: number, month: number, day: number, hour = 9, minute = 0) =>
  new Date(year, month - 1, day, hour, minute).getTime();

describe('AC-5.3, AC-5.5 and AC-5.6: flight IDs', () => {
  test.each([
    ['M300', {}, 'M300-261220-01'],
    ['STRV', { 'M300-261220': 3 }, 'STRV-261220-01'],
    ['E400', { 'E400-261220': 1 }, 'E400-261220-02'],
    ['HEXV', { 'E400-261220': 1, 'HEXV-261219': 4 }, 'HEXV-261220-01'],
    ['E400', { 'E400-261220': 9 }, 'E400-261220-10'],
  ])('%s with %j used is %s', (code, used, id) => {
    const next = nextFlightId(code, used, local(2026, 12, 20));
    expect(next.id).toBe(id);
    expect(next.id).toMatch(/^[A-Z0-9]{4}-\d{6}-\d{2}$/);
  });

  test('using an ID moves that aircraft on and leaves the others', () => {
    const first = nextFlightId('E400', { 'M300-261220': 2 }, local(2026, 12, 20));
    expect(first.lastNumbers).toEqual({ 'M300-261220': 2, 'E400-261220': 1 });
    expect(nextFlightId('E400', first.lastNumbers, local(2026, 12, 20)).id).toBe('E400-261220-02');
  });

  test('a new day starts at local midnight, and another year is another ID', () => {
    const { lastNumbers } = nextFlightId('E400', {}, local(2026, 12, 20, 23, 59));
    expect(nextFlightId('E400', lastNumbers, local(2026, 12, 20, 23, 59)).id).toBe('E400-261220-02');
    expect(nextFlightId('E400', lastNumbers, local(2026, 12, 21, 0, 0)).id).toBe('E400-261221-01');
    expect(nextFlightId('E400', lastNumbers, local(2027, 12, 20)).id).toBe('E400-271220-01');
  });

  test('single-digit months and days are padded', () => {
    expect(nextFlightId('E400', {}, local(2027, 1, 5)).id).toBe('E400-270105-01');
  });
});

test('a code is used once any flight ID contains it', () => {
  expect(isCodeUsed('HEXV', { 'HEXV-261220': 1 })).toBe(true);
  expect(isCodeUsed('HEXV', { 'E400-261220': 1 })).toBe(false);
});

describe('AC-11.6: flight numbers read from a Log Sheet', () => {
  const day = local(2026, 12, 22);

  test('the next flight carries on from the highest number in the Sheet', () => {
    const raised = raiseLastNumbers({}, ['E400-261222-01', 'E400-261222-02', 'E400-261222-02', 'E400-261222-01']);
    expect(raised).toEqual({ 'E400-261222': 2 });
    expect(nextFlightId('E400', raised, day).id).toBe('E400-261222-03');
  });

  test('a higher number already used on the phone stays', () => {
    expect(raiseLastNumbers({ 'E400-261222': 5 }, ['E400-261222-02'])).toEqual({ 'E400-261222': 5 });
  });

  test('other aircraft and other days are separate', () => {
    const used = { 'M300-261222': 1, 'E400-261221': 4 };
    expect(raiseLastNumbers(used, ['E400-261222-02', 'HEXV-261222-07'])).toEqual({ ...used, 'E400-261222': 2, 'HEXV-261222': 7 });
  });

  test('cells that are not flight IDs are ignored', () => {
    const cells = ['', 'E400', 'e400-261222-09', 'E400-261222-9', 'E400-261222-00', 'see E400-261222-09', 'E400-261222-09 (test)', '261222'];
    expect(raiseLastNumbers({ 'E400-261222': 1 }, cells)).toEqual({ 'E400-261222': 1 });
    expect(raiseLastNumbers({}, cells)).toEqual({});
  });

  test('a number past 99 counts', () => {
    expect(raiseLastNumbers({ 'E400-261222': 99 }, ['E400-261222-100'])).toEqual({ 'E400-261222': 100 });
  });
});
