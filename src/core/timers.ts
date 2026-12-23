import type { FlightTimes, Timestamp } from './types';

const MINUTE_MS = 60_000;
const SOAK_MS = 10 * MINUTE_MS;

/** Milliseconds of soak left, from the stored start time. Null when no soak has been started. */
export function soakRemaining(soakStartAt: Timestamp | null, now: Timestamp): number | null {
  if (soakStartAt === null) return null;
  return Math.min(SOAK_MS, Math.max(0, soakDoneAt(soakStartAt) - now));
}

/** When a soak started at this time will be done. */
export function soakDoneAt(soakStartAt: Timestamp): Timestamp {
  return soakStartAt + SOAK_MS;
}

/** When the soak finished. Null until it has. */
export function soakEndAt(soakStartAt: Timestamp | null, now: Timestamp): Timestamp | null {
  return soakStartAt !== null && soakRemaining(soakStartAt, now) === 0 ? soakDoneAt(soakStartAt) : null;
}

export interface FlightClock {
  elapsedMs: number;
  /** True once the flight has gone past its planned time. */
  overrun: boolean;
}

/** The flight timer, from the stored takeoff time. Null before takeoff. */
export function flightClock(
  { takeoffAt, landingAt }: FlightTimes,
  plannedMinutes: number | null,
  now: Timestamp,
): FlightClock | null {
  if (takeoffAt === null) return null;
  const elapsedMs = Math.max(0, (landingAt ?? now) - takeoffAt);
  return { elapsedMs, overrun: plannedMinutes !== null && elapsedMs > plannedMinutes * MINUTE_MS };
}
