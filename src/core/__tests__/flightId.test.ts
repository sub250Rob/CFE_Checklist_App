import { isCodeUsed, nextFlightId } from '../flightId';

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
