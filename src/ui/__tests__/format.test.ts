import { countdown, stopwatch } from '../format';

test('a countdown shows 0:00 only when the time is up', () => {
  expect([600_000, 599_001, 60_000, 500, 0].map(countdown)).toEqual(['10:00', '10:00', '1:00', '0:01', '0:00']);
});

test('a stopwatch shows only whole seconds gone by', () => {
  expect([0, 999, 59_999, 60_000, 4_512_000].map(stopwatch)).toEqual(['0:00', '0:00', '0:59', '1:00', '75:12']);
});
