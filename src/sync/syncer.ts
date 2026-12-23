import type { Cell, SheetRow } from '../core/sheetRows';
import { lineUp, sheetRows } from '../core/sheetRows';
import type { Entry, Timestamp } from '../core/types';
import type { Sheet, Store, StoredEntry } from '../storage/store';
import type { LogContents, SheetsClient, SheetsProblem } from './sheetsClient';
import { SheetsError } from './sheetsClient';

export interface SyncerParts {
  store: Pick<Store, 'waiting' | 'markSent' | 'markSynced'>;
  client: SheetsClient;
  now: () => Timestamp;
  /** Calls `run` after `ms`. Returns a function that cancels it. */
  setTimer: (run: () => void, ms: number) => () => void;
  /** Called when an entry has synced, and at the end of every run. */
  onChange: () => void;
}

/** A Sheet that needs the pilot to do something before its entries can go. */
export interface Attention {
  sheet: Sheet;
  problem: SheetsProblem;
  /** Tabs and headers the Sheet lacks, when that is the problem. */
  missing: string[];
}

export interface SyncStatus {
  waiting: number;
  attention: Attention[];
}

const SECOND = 1000;
const FIRST_RETRY = 10 * SECOND;
const LONGEST_RETRY = 5 * 60 * SECOND;
/** Google works on one request for up to 3 minutes, so its rows can turn up that long after a lost reply. */
const REPLY_WAIT = 3 * 60 * SECOND;

/** How long to wait after this many failures in a row. */
function retryDelay(failures: number): number {
  return Math.min(FIRST_RETRY * 2 ** (failures - 1), LONGEST_RETRY);
}

interface Trouble {
  failures: number;
  /** Infinity when waiting won't fix it. */
  retryAt: Timestamp;
  attention: Attention | null;
}

function needsAttention(sheet: Sheet, error: unknown): Attention | null {
  if (!(error instanceof SheetsError)) return null;
  const { problem, missing } = error;
  return problem === 'unavailable' || problem === 'no_reply' ? null : { sheet, problem, missing };
}

interface SheetQueue {
  sheet: Sheet;
  entries: Entry[];
  /** Until then, Google may still be adding something sent earlier. */
  replyWaitOver: Timestamp;
}

/** The entries for each Sheet, in the order saved. Entries with no Sheet yet are left out. */
function bySheet(waiting: StoredEntry[]): SheetQueue[] {
  const queues = new Map<string, SheetQueue>();
  for (const { sheet, entry, sentAt } of waiting) {
    if (!sheet) continue;
    const queue = queues.get(keyOf(sheet)) ?? { sheet, entries: [], replyWaitOver: 0 };
    queue.entries.push(entry);
    if (sentAt !== null) queue.replyWaitOver = Math.max(queue.replyWaitOver, sentAt + REPLY_WAIT);
    queues.set(keyOf(sheet), queue);
  }
  return [...queues.values()];
}

function keyOf({ account, sheetId }: Sheet): string {
  return `${account} ${sheetId}`;
}

/** An entry's cells for both tabs. Fails if the Sheet lacks a tab or header. */
function cellsFor(log: LogContents, entry: Entry): { inspection: Cell[]; items: Cell[][] } {
  const missing = new Set<string>();
  const place = (tab: string, headers: string[] | null, row: SheetRow): Cell[] => {
    if (!headers) {
      missing.add(`${tab} tab`);
      return [];
    }
    const linedUp = lineUp(headers, row);
    if (linedUp.ok) return linedUp.cells;
    linedUp.missing.forEach((header) => missing.add(`${tab}: ${header}`));
    return [];
  };
  const rows = sheetRows(entry);
  const inspection = place('Inspections', log.inspectionsHeaders, rows.inspection);
  const items = rows.items.map((row) => place('Items', log.itemsHeaders, row));
  if (missing.size > 0) throw new SheetsError('headers_missing', [...missing]);
  return { inspection, items };
}

export type Syncer = ReturnType<typeof createSyncer>;

/** Sends waiting entries to their Sheets, in order and without duplicates. */
export function createSyncer({ store, client, now, setTimer, onChange }: SyncerParts) {
  const troubles = new Map<string, Trouble>();
  let cancelTimer = () => {};
  let running: Promise<void> | null = null;
  let asked = false;

  /** One run at a time. Asking during a run makes it go round once more. */
  function start(): Promise<void> {
    running ??= run();
    return running;
  }

  async function run(): Promise<void> {
    cancelTimer();
    try {
      do {
        const tryEverything = asked;
        asked = false;
        await sendAll(tryEverything);
      } while (asked);
      scheduleNext();
      onChange();
    } finally {
      running = null;
    }
  }

  async function sendAll(tryEverything: boolean): Promise<void> {
    for (const { sheet, entries, replyWaitOver } of bySheet(store.waiting())) {
      const key = keyOf(sheet);
      const retryAt = tryEverything ? 0 : (troubles.get(key)?.retryAt ?? 0);
      if (Math.max(replyWaitOver, retryAt) > now()) continue;
      try {
        await send(sheet, entries);
        troubles.delete(key);
      } catch (error) {
        const failures = (troubles.get(key)?.failures ?? 0) + 1;
        const attention = needsAttention(sheet, error);
        troubles.set(key, { failures, retryAt: attention ? Infinity : now() + retryDelay(failures), attention });
      }
    }
  }

  function scheduleNext(): void {
    const next = Math.min(
      ...bySheet(store.waiting()).map(({ sheet, replyWaitOver }) => Math.max(replyWaitOver, troubles.get(keyOf(sheet))?.retryAt ?? 0)),
    );
    if (next < Infinity) cancelTimer = setTimer(() => void start(), next - now());
  }

  async function append(sheet: Sheet, log: LogContents, entry: Entry): Promise<void> {
    const { inspection, items } = cellsFor(log, entry);
    store.markSent(entry.entryId, now());
    try {
      await client.append(sheet, inspection, items);
    } catch (error) {
      const nothingWritten = error instanceof SheetsError && error.problem !== 'no_reply';
      store.markSent(entry.entryId, nothingWritten ? null : now());
      throw error;
    }
  }

  async function send(sheet: Sheet, entries: Entry[]): Promise<void> {
    const log = await client.read(sheet);
    const alreadyThere = new Set(log.entryIds);
    for (const entry of entries) {
      if (!alreadyThere.has(entry.entryId)) await append(sheet, log, entry);
      store.markSynced(entry.entryId, now());
      onChange();
    }
  }

  return {
    /** Sends what is waiting now. Call on opening the app, after a Save and when the network returns. */
    sync(): Promise<void> {
      asked = true;
      return start();
    },

    status(): SyncStatus {
      const waiting = store.waiting();
      const attention = bySheet(waiting).flatMap(({ sheet }) => troubles.get(keyOf(sheet))?.attention ?? []);
      return { waiting: waiting.length, attention };
    },
  };
}
