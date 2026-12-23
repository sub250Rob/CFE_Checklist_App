import { newAppState } from '../core/appState';
import type { AppState, Entry, Timestamp, VehicleId, Vehicles } from '../core/types';
import type { Db } from './db';

/** A Google Sheet, and the account it is reached through. */
export interface Sheet {
  account: string;
  sheetId: string;
}

export interface StoredEntry {
  entry: Entry;
  /** Where it goes. Null until a Sheet is connected. */
  sheet: Sheet | null;
  /** Null while it is waiting to sync. */
  syncedAt: Timestamp | null;
}

export interface Loaded {
  state: AppState;
  /** True when there was a stored state that couldn't be read. It is kept, and `state` is a new one. */
  unreadable: boolean;
}

/** Raise this when the shape of the stored state changes, and teach stateFromJson to read the old one. */
const STATE_VERSION = 1;

const TABLES = `
  CREATE TABLE IF NOT EXISTS state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    json TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS entries (
    saved_order INTEGER PRIMARY KEY AUTOINCREMENT,
    entry_id TEXT NOT NULL UNIQUE,
    json TEXT NOT NULL,
    account TEXT,
    sheet_id TEXT,
    synced_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS unreadable_state (json TEXT NOT NULL);
`;

interface EntryRow {
  json: string;
  account: string | null;
  sheet_id: string | null;
  synced_at: Timestamp | null;
}

function entryFromRow({ json, account, sheet_id: sheetId, synced_at: syncedAt }: EntryRow): StoredEntry {
  const sheet = account !== null && sheetId !== null ? { account, sheetId } : null;
  return { entry: JSON.parse(json), sheet, syncedAt };
}

/** The chosen aircraft is stored by ID, so its gear always comes from the current app version. */
function stateToJson({ chosen, ...rest }: AppState): string {
  const aircraft = chosen && { vehicleId: chosen.vehicle.id, profileCode: chosen.profileCode };
  return JSON.stringify({ ...rest, version: STATE_VERSION, chosen: aircraft });
}

/** Null when it can't be read: damaged, or written by a newer app version. */
function stateFromJson(json: string, vehicles: Vehicles): AppState | null {
  try {
    const { version, chosen, ...rest } = JSON.parse(json);
    if (version !== STATE_VERSION) return null;
    if (chosen === null) return { ...rest, chosen };
    const vehicle = vehicles[chosen.vehicleId as VehicleId];
    return vehicle ? { ...rest, chosen: { vehicle, profileCode: chosen.profileCode } } : null;
  } catch {
    return null;
  }
}

export type Store = ReturnType<typeof openStore>;

/** Storage on the phone: the app's state, and every saved entry. Everything here throws if storing fails. */
export function openStore(db: Db, vehicles: Vehicles) {
  db.exec(TABLES);

  const writeState = (state: AppState) => db.run('INSERT OR REPLACE INTO state (id, json) VALUES (1, ?)', [stateToJson(state)]);

  const readEntries = () => db.all<EntryRow>('SELECT * FROM entries ORDER BY saved_order').map(entryFromRow);

  return {
    load(): Loaded {
      const [stored] = db.all<{ json: string }>('SELECT json FROM state');
      if (!stored) return { state: newAppState(), unreadable: false };
      const state = stateFromJson(stored.json, vehicles);
      if (state) return { state, unreadable: false };
      db.transaction(() => {
        db.exec('INSERT INTO unreadable_state (json) SELECT json FROM state');
        db.exec('DELETE FROM state');
      });
      return { state: newAppState(), unreadable: true };
    },

    /** Call after every change. */
    saveState(state: AppState): void {
      writeState(state);
    },

    /** Call after a Save. Stores the entry and the state together, or neither. */
    saveEntry(state: AppState, entry: Entry, sheet: Sheet | null): void {
      db.transaction(() => {
        db.run('INSERT INTO entries (entry_id, json, account, sheet_id) VALUES (?, ?, ?, ?)', [
          entry.entryId,
          JSON.stringify(entry),
          sheet?.account ?? null,
          sheet?.sheetId ?? null,
        ]);
        writeState(state);
      });
    },

    /** Every saved entry, in the order saved. */
    entries(): StoredEntry[] {
      return readEntries();
    },

    /** The entries not yet synced, in the order saved. */
    waiting(): StoredEntry[] {
      return readEntries().filter((stored) => stored.syncedAt === null);
    },

    markSynced(entryId: string, at: Timestamp): void {
      db.run('UPDATE entries SET synced_at = ? WHERE entry_id = ?', [at, entryId]);
    },

    /** Gives this Sheet to the entries saved before any was connected. */
    connectSheet({ account, sheetId }: Sheet): void {
      db.run('UPDATE entries SET account = ?, sheet_id = ? WHERE account IS NULL', [account, sheetId]);
    },
  };
}
