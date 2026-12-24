import type { Cell } from '../core/sheetRows';
import type { Timestamp } from '../core/types';
import type { Sheet } from '../storage/store';

/** What is in a Log Sheet already. Headers are null when the tab doesn't exist. */
export interface LogContents {
  inspectionsHeaders: string[] | null;
  itemsHeaders: string[] | null;
  /** The entry_id column of the Inspections tab. */
  entryIds: string[];
  /** Its flight_id column. */
  flightIds: string[];
}

/**
 * Why a call to Google failed.
 * - `unavailable`: no network, or Google is busy. Nothing was written, and trying later may work.
 * - `no_reply`: the request went out but no answer came. The rows may be there, or may still arrive.
 * - `sign_in`: the account has to sign in again.
 * - `sheet_unusable`: the Sheet is gone, closed to this account, or refuses the rows.
 * - `headers_missing`: a tab or header the app needs isn't there. `missing` names them.
 */
export type SheetsProblem = 'unavailable' | 'no_reply' | 'sign_in' | 'sheet_unusable' | 'headers_missing';

export class SheetsError extends Error {
  constructor(
    readonly problem: SheetsProblem,
    readonly missing: string[] = [],
    /** What Google said, for a problem the app has no words of its own for. */
    readonly detail = '',
  ) {
    super([problem, ...missing].join(': '));
  }
}

/** The two things sync needs from Google. Both fail with a SheetsError, and must settle within 30 seconds. */
export interface SheetsClient {
  read(sheet: Sheet): Promise<LogContents>;
  /** Adds the rows to both tabs in one request, which Google applies completely or not at all. */
  append(sheet: Sheet, inspection: Cell[], items: Cell[][]): Promise<void>;
}

/** A Log Sheet in a pilot's Google Drive. */
export interface LogSheetFile {
  sheetId: string;
  name: string;
}

/** What connecting needs besides. Both fail with a SheetsError. */
export interface GoogleSheets extends SheetsClient {
  /** The Log Sheets this app made in the account, newest first, without those in the trash. */
  list(account: string): Promise<(LogSheetFile & { createdAt: Timestamp })[]>;
  /** Makes an empty Log Sheet. After `no_reply` it may exist all the same. */
  create(account: string): Promise<LogSheetFile>;
}
