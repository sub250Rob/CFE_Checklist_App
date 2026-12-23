import type { Timestamp } from '../core/types';

/** Minutes and seconds left, like 7:42. Shows 0:00 only once the time is really up. */
export function countdown(ms: number): string {
  return stopwatch(Math.ceil(ms / 1000) * 1000);
}

/** Minutes and seconds gone by, like 18:24. */
export function stopwatch(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${twoDigits(seconds % 60)}`;
}

/** Local time, like 14:05. */
export function timeOfDay(at: Timestamp): string {
  const date = new Date(at);
  return `${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The time, with the date in front when it isn't today: Dec 22, 14:05. */
export function moment(at: Timestamp, now: Timestamp): string {
  const date = new Date(at);
  if (date.toDateString() === new Date(now).toDateString()) return timeOfDay(at);
  return `${MONTHS[date.getMonth()]} ${date.getDate()}, ${timeOfDay(at)}`;
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}
