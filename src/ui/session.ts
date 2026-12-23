import { save } from '../core/appState';
import type { AppState, LogTab, SaveResult, Timestamp, Vehicles } from '../core/types';
import type { Notifier } from '../notifications/soakAlert';
import { updateSoakAlert } from '../notifications/soakAlert';
import type { Store, StoredEntry } from '../storage/store';

export interface Services {
  store: Store;
  vehicles: Vehicles;
  notifier: Notifier;
  now: () => Timestamp;
  /** A new UUID for each entry. */
  newId: () => string;
}

/** What the screens show. */
export interface View {
  state: AppState;
  /** Every entry on the phone, oldest first. */
  entries: StoredEntry[];
  /** The last thing that went wrong. Null once a later change works. */
  problem: string | null;
  /** True when the stored checklist couldn't be read, so the app started blank. */
  unreadable: boolean;
}

export type SaveOutcome = { ok: true } | Extract<SaveResult, { ok: false }> | { ok: false; reason: 'not_stored' };

const NOT_SET = 'The soak is running, but its alert could not be set. Watch the countdown.';
const NOT_CANCELLED = 'The soak alert could not be cancelled, so it may still sound.';

function notStored(error: unknown): string {
  return `The phone couldn't store that, so it isn't saved. (${error instanceof Error ? error.message : String(error)})`;
}

export type Session = ReturnType<typeof createSession>;

/** The running app: every change goes through here, is stored, and only then shown. */
export function createSession({ store, vehicles, notifier, now, newId }: Services) {
  const { state, unreadable } = store.load();
  let view: View = { state, entries: store.entries(), problem: null, unreadable };
  const listeners = new Set<() => void>();

  const show = (changes: Partial<View>) => {
    view = { ...view, ...changes };
    listeners.forEach((listener) => listener());
  };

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

    save(tab: LogTab): SaveOutcome {
      const result = save(view.state, tab, newId(), now());
      if (!result.ok) return result;
      const { state: next, entry } = result;
      try {
        store.saveEntry(next, entry, null);
      } catch (error) {
        show({ problem: notStored(error) });
        return { ok: false, reason: 'not_stored' };
      }
      show({ state: next, entries: [...view.entries, { entry, sheet: null, syncedAt: null, sentAt: null }], problem: null });
      return { ok: true };
    },
  };
}
