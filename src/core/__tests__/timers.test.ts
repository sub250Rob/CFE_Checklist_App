import { flightClock, soakEndAt, soakRemaining } from '../timers';

const START = Date.parse('2026-12-22T09:00:00-08:00');
const after = (minutes: number, seconds = 0) => START + (minutes * 60 + seconds) * 1000;
const clock = (minutes: number, seconds = 0) => (minutes * 60 + seconds) * 1000;

describe('AC-6.1: soak time remaining', () => {
  test.each([
    ['at the start', after(0), clock(10)],
    ['at 9:59', after(9, 59), clock(0, 1)],
    ['at 10:00', after(10), 0],
    ['the next day', after(24 * 60), 0],
  ])('%s', (_name, now, left) => {
    expect(soakRemaining(START, now)).toBe(left);
  });

  test('is null when no soak was started', () => {
    expect(soakRemaining(null, START)).toBeNull();
  });

  test('never shows more than 10:00 when the phone clock moves backwards', () => {
    expect(soakRemaining(START, after(-3))).toBe(clock(10));
  });
});

test('the soak end is the start plus 10:00, and null until then', () => {
  expect(soakEndAt(null, START)).toBeNull();
  expect(soakEndAt(START, after(9, 59))).toBeNull();
  expect(soakEndAt(START, after(10))).toBe(after(10));
  expect(soakEndAt(START, after(45))).toBe(after(10));
});

describe('AC-8.1 and AC-8.2: flight timer', () => {
  const flying = { takeoffAt: START, landingAt: null };

  test('is null before takeoff', () => {
    expect(flightClock({ takeoffAt: null, landingAt: null }, 25, START)).toBeNull();
  });

  test('counts from takeoff, however long the phone was asleep', () => {
    expect(flightClock(flying, 25, after(20))).toEqual({ elapsedMs: clock(20), overrun: false });
  });

  test('is over only once past the planned time', () => {
    expect(flightClock(flying, 25, after(25))?.overrun).toBe(false);
    expect(flightClock(flying, 25, after(25, 1))?.overrun).toBe(true);
  });

  test('stops at landing and stays over if the flight ran over', () => {
    expect(flightClock({ takeoffAt: START, landingAt: after(26) }, 25, after(90))).toEqual({
      elapsedMs: clock(26),
      overrun: true,
    });
    expect(flightClock({ takeoffAt: START, landingAt: after(24) }, 25, after(90))?.overrun).toBe(false);
  });

  test('is never over without a planned time', () => {
    expect(flightClock(flying, null, after(300))).toEqual({ elapsedMs: clock(300), overrun: false });
  });

  test('never goes below zero when the phone clock moves backwards', () => {
    expect(flightClock(flying, 25, after(-3))?.elapsedMs).toBe(0);
  });
});
