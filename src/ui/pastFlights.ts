import type { StoredEntry } from '../storage/store';

export interface PastFlight {
  flightId: string;
  /** Oldest first. */
  entries: StoredEntry[];
}

/** Every flight with a saved entry, the newest first. `entries` come oldest first. */
export function pastFlights(entries: StoredEntry[]): PastFlight[] {
  const flights = new Map<string, PastFlight>();
  for (const stored of entries) {
    const { flightId } = stored.entry;
    const flight = flights.get(flightId) ?? { flightId, entries: [] };
    flight.entries.push(stored);
    flights.set(flightId, flight);
  }
  return [...flights.values()].reverse();
}
