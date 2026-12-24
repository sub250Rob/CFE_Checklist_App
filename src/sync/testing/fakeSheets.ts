import type { Cell, SheetRow } from '../../core/sheetRows';
import type { Sheet } from '../../storage/store';
import type { GoogleSheets } from '../sheetsClient';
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

/** How an append can go wrong, or making a Log Sheet, where `after_write` leaves one behind.
 *  `arrives_late`: no reply, and the rows land only when `landLate` is called. */
type AppendFailure = 'before_write' | 'after_write' | 'arrives_late' | 'unknown_error';

/** A stand-in for Google that keeps Sheets in memory and can be told to fail. */
export function fakeSheets() {
  const files = new Map<string, { account: string; name: string; inspections: Tab | null; items: Tab | null }>();
  const refused = new Set<string>();
  const appendFailures: AppendFailure[] = [];
  const late: (() => void)[] = [];
  const calls: string[] = [];
  let online = true;
  let duringAppend: (() => void) | null = null;
  let signedIn: (() => string | null) | null = null;
  let made = 0;

  const reach = (account: string) => {
    if (!online) throw new SheetsError('unavailable');
    if (refused.has(account) || (signedIn && signedIn() !== account)) throw new SheetsError('sign_in');
  };
  const open = (sheet: Sheet) => {
    reach(sheet.account);
    const file = files.get(sheet.sheetId);
    if (!file) throw new SheetsError('sheet_unusable');
    return file;
  };
  const byName = (tab: Tab | null): SheetRow[] =>
    (tab?.rows ?? []).map((cells) => Object.fromEntries(cells.map((cell, i) => [tab?.headers[i], cell])));

  const addSheet = (sheet: Sheet, inspections: string[] | null = INSPECTIONS, items: string[] | null = ITEMS, name = 'Calypso flight log') =>
    void files.set(sheet.sheetId, {
      account: sheet.account,
      name,
      inspections: inspections && { headers: inspections, rows: [] },
      items: items && { headers: items, rows: [] },
    });

  const client: GoogleSheets = {
    async read(sheet) {
      calls.push(`read ${sheet.sheetId}`);
      const { inspections, items } = open(sheet);
      const cellsUnder = (header: string) => {
        const column = inspections?.headers.indexOf(header) ?? -1;
        return column < 0 ? [] : (inspections?.rows ?? []).map((cells) => String(cells[column]));
      };
      return {
        inspectionsHeaders: inspections?.headers ?? null,
        itemsHeaders: items?.headers ?? null,
        entryIds: cellsUnder('entry_id'),
        flightIds: cellsUnder('flight_id'),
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
    async list(account) {
      calls.push(`list ${account}`);
      reach(account);
      return [...files]
        .filter(([, file]) => file.account === account)
        .map(([sheetId, { name }]) => ({ sheetId, name, createdAt: Date.parse('2026-12-20T17:00:00Z') }))
        .reverse();
    },
    async create(account) {
      calls.push(`create ${account}`);
      // The real client can't tell whether the request got out.
      if (!online) throw new SheetsError('no_reply');
      reach(account);
      const failure = appendFailures.shift();
      const sheetId = `made-${++made}`;
      if (failure !== 'before_write') addSheet({ account, sheetId });
      if (failure) throw new SheetsError('no_reply');
      return { sheetId, name: 'Calypso flight log' };
    },
  };

  return {
    client,
    /** Every call so far, like "append sheet-lab". */
    calls,
    addSheet,
    removeSheet: (sheet: Sheet) => void files.delete(sheet.sheetId),
    /** From now on only the account signed in is let through, as with the real Google. */
    onlyFor: (account: () => string | null) => void (signedIn = account),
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
