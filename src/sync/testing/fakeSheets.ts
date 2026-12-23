import type { Cell, SheetRow } from '../../core/sheetRows';
import type { Sheet } from '../../storage/store';
import type { SheetsClient } from '../sheetsClient';
import { SheetsError } from '../sheetsClient';

interface Tab {
  headers: string[];
  rows: Cell[][];
}

export const INSPECTIONS = (
  'entry_id flight_id saved_at aircraft build_profile phase checked total unchecked_items general_notes ' +
  'lens_clean sd_installed soak_start_at soak_end_at calibrated_at planned_min actual_min takeoff_at landing_at'
).split(' ');
export const ITEMS = 'entry_id flight_id item_id group label status note'.split(' ');

/** How an append can go wrong. `arrives_late`: no reply, and the rows land only when `landLate` is called. */
type AppendFailure = 'before_write' | 'after_write' | 'arrives_late' | 'unknown_error';

/** A stand-in for Google that keeps Sheets in memory and can be told to fail. */
export function fakeSheets() {
  const files = new Map<string, { inspections: Tab | null; items: Tab | null }>();
  const refused = new Set<string>();
  const appendFailures: AppendFailure[] = [];
  const late: (() => void)[] = [];
  const calls: string[] = [];
  let online = true;
  let duringAppend: (() => void) | null = null;

  const open = (sheet: Sheet) => {
    if (!online) throw new SheetsError('unavailable');
    if (refused.has(sheet.account)) throw new SheetsError('sign_in');
    const file = files.get(sheet.sheetId);
    if (!file) throw new SheetsError('sheet_unusable');
    return file;
  };
  const byName = (tab: Tab | null): SheetRow[] =>
    (tab?.rows ?? []).map((cells) => Object.fromEntries(cells.map((cell, i) => [tab?.headers[i], cell])));

  const client: SheetsClient = {
    async read(sheet) {
      calls.push(`read ${sheet.sheetId}`);
      const { inspections, items } = open(sheet);
      const column = inspections?.headers.indexOf('entry_id') ?? -1;
      return {
        inspectionsHeaders: inspections?.headers ?? null,
        itemsHeaders: items?.headers ?? null,
        entryIds: column < 0 ? [] : (inspections?.rows ?? []).map((cells) => String(cells[column])),
      };
    },
    async append(sheet, inspection, itemRows) {
      calls.push(`append ${sheet.sheetId}`);
      const { inspections, items } = open(sheet);
      const write = () => {
        inspections?.rows.push(inspection);
        items?.rows.push(...itemRows);
      };
      duringAppend?.();
      duringAppend = null;
      const failure = appendFailures.shift();
      if (failure === 'before_write') throw new SheetsError('unavailable');
      if (failure === 'unknown_error') throw new Error('unexpected');
      if (failure === 'arrives_late') late.push(write);
      else write();
      if (failure) throw new SheetsError('no_reply');
    },
  };

  return {
    client,
    /** Every call so far, like "append sheet-lab". */
    calls,
    addSheet(sheet: Sheet, inspections: string[] | null = INSPECTIONS, items: string[] | null = ITEMS) {
      files.set(sheet.sheetId, {
        inspections: inspections && { headers: inspections, rows: [] },
        items: items && { headers: items, rows: [] },
      });
    },
    inspections: (sheet: Sheet) => byName(files.get(sheet.sheetId)?.inspections ?? null),
    items: (sheet: Sheet) => byName(files.get(sheet.sheetId)?.items ?? null),
    setOnline: (value: boolean) => void (online = value),
    refuseSignIn: (account: string) => void refused.add(account),
    /** The next appends fail in these ways, in order. */
    failAppends: (...failures: AppendFailure[]) => void appendFailures.push(...failures),
    landLate: () => late.splice(0).forEach((write) => write()),
    whileAppending: (action: () => void) => void (duringAppend = action),
  };
}
