import { save } from '../core/appState';
import type { AppState, LogTab, SaveResult, Timestamp, Vehicles } from '../core/types';
import type { Notifier } from '../notifications/soakAlert';
import { updateSoakAlert } from '../notifications/soakAlert';
import type { Connection, Sheet, Store, StoredEntry } from '../storage/store';
import type { GoogleAccount } from '../sync/googleAccount';
import type { GoogleSheets, LogSheetFile } from '../sync/sheetsClient';
import type { Attention, SyncerParts } from '../sync/syncer';
import { createSyncer } from '../sync/syncer';
import { createConnecting } from './connecting';
import { notStored, wordsOf } from './errorWords';

export interface Services {
  store: Store;
  vehicles: Vehicles;
  notifier: Notifier;
  now: () => Timestamp;
  /** A new UUID for each entry. */
  newId: () => string;
  client: GoogleSheets;
  google: GoogleAccount;
  setTimer: SyncerParts['setTimer'];
}

/** What the screens show. */
export interface View extends Connection {
  state: AppState;
  /** Every entry on the phone, oldest first. */
  entries: StoredEntry[];
  /** The last thing that went wrong. Null once a later change works. */
  problem: string | null;
  /** True when the stored checklist couldn't be read, so the app started blank. */
  unreadable: boolean;
  /** Log Sheets that can't take their entries until the pilot does something. */
  attention: Attention[];
  /** The account's Log Sheets, while the pilot is choosing one. */
  choices: (LogSheetFile & { createdAt: Timestamp })[] | null;
  /** True while connecting waits for Google or for the sign-in screen. */
  busy: boolean;
}

export type SaveOutcome = { ok: true } | Extract<SaveResult, { ok: false }> | { ok: false; reason: 'not_stored' };

const NOT_SET = 'The soak is running, but its alert could not be set. Watch the countdown.';
const NOT_CANCELLED = 'The soak alert could not be cancelled, so it may still sound.';

export type Session = ReturnType<typeof createSession>;

/** The running app: every change goes through here, is stored, and only then shown. */
export function createSession({ store, vehicles, notifier, now, newId, client, google, setTimer }: Services) {
  const { state, unreadable } = store.load();
  let view: View = {
    state,
    entries: store.entries(),
    problem: null,
    unreadable,
    attention: [],
    ...store.connection(),
    choices: null,
    busy: false,
  };
  const listeners = new Set<() => void>();

  const show = (changes: Partial<View>) => {
    view = { ...view, ...changes };
    listeners.forEach((listener) => listener());
  };

  const syncer = createSyncer({
    store,
    client,
    now,
    setTimer,
    onChange() {
      const waiting = new Set(store.waiting().map((stored) => stored.entry.entryId));
      const entries = view.entries.map((stored) =>
        stored.syncedAt === null && !waiting.has(stored.entry.entryId) ? { ...stored, syncedAt: now() } : stored,
      );
      show({ entries, attention: syncer.status().attention });
    },
  });

  const sync = () =>
    syncer.sync().catch((error: unknown) => show({ problem: `Sync stopped. The entries are still on the phone. (${wordsOf(error)})` }));

  return {
    vehicles,
    now,
    view: () => view,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    /** Applies a change to the latest state, so quick taps can't undo each other. False if it couldn't be stored. */
    change(edit: (state: AppState) => AppState): boolean {
      const next = edit(view.state);
      try {
        store.saveState(next);
      } catch (error) {
        show({ problem: notStored(error) });
        return false;
      }
      const before = view.state.checklist;
      show({ state: next, problem: null });
      updateSoakAlert(notifier, before, next.checklist).catch(() =>
        show({ problem: next.checklist.payloadTimes.soakStartAt === null ? NOT_CANCELLED : NOT_SET }),
      );
      return true;
    },

    /** Sends what is waiting. */
    sync,

    /** False in a copy of the app that can't sign in to Google. */
    canSignIn: google.available,
    ...createConnecting({ store, client, google, view: () => view, show, sync }),

    /** Gives a stuck Log Sheet's waiting entries to the connected one, and sends them. */
    sendToCurrent(from: Sheet): void {
      const { sheet } = view;
      if (sheet === null) return;
      try {
        store.moveWaiting(from, sheet);
      } catch (error) {
        show({ problem: notStored(error) });
        return;
      }
      show({ entries: store.entries(), problem: null });
      void sync();
    },

    save(tab: LogTab): SaveOutcome {
      const result = save(view.state, tab, newId(), now());
      if (!result.ok) return result;
      const { state: next, entry } = result;
      const { sheet } = view;
      try {
        store.saveEntry(next, entry, sheet);
      } catch (error) {
        show({ problem: notStored(error) });
        return { ok: false, reason: 'not_stored' };
      }
      show({ state: next, entries: [...view.entries, { entry, sheet, syncedAt: null, sentAt: null }], problem: null });
      void sync();
      return { ok: true };
    },
  };
}
