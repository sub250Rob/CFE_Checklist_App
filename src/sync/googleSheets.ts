import type { Cell } from '../core/sheetRows';
import { INSPECTION_COLUMNS, ITEM_COLUMNS } from '../core/sheetRows';
import type { Sheet } from '../storage/store';
import type { GoogleSheets, LogContents } from './sheetsClient';
import { SheetsError } from './sheetsClient';
import type { SyncerParts } from './syncer';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
/** The longest any one call may take. */
const LIMIT = 30_000;
const NEW_SHEET_NAME = 'Calypso flight log';

export interface GoogleSheetsParts {
  fetch: typeof fetch;
  /** The account's pass for Google. `refused` is one Google has just turned down. Fails with a SheetsError. */
  getPass: (account: string, refused?: string) => Promise<string>;
  setTimer: SyncerParts['setTimer'];
}

/** Sends one request and gives its JSON. With a body it is a write. */
type Ask = <Reply>(url: string, body?: unknown) => Promise<Reply>;

interface TabIds {
  inspections?: number;
  items?: number;
}

/** The real Google, over plain web requests. */
export function googleSheets({ fetch, getPass, setTimer }: GoogleSheetsParts): GoogleSheets {
  /** Each Log Sheet's tab numbers, as last read. */
  const knownTabs = new Map<string, TabIds>();

  /** Runs some requests for an account, within the limit. */
  function talk<T>(account: string, work: (ask: Ask) => Promise<T>): Promise<T> {
    const stop = new AbortController();
    /** True while Google may be carrying out a write. */
    let writing = false;
    const noAnswer = () => new SheetsError(writing ? 'no_reply' : 'unavailable');

    const send = async (url: string, pass: string, body: unknown): Promise<{ status: number; reply: unknown }> => {
      // After the limit the caller was told that nothing went out, so nothing may.
      if (stop.signal.aborted) throw noAnswer();
      writing = body !== undefined;
      const headers = { Authorization: `Bearer ${pass}`, 'Content-Type': 'application/json' };
      const init = body === undefined ? { headers } : { headers, method: 'POST', body: JSON.stringify(body) };
      try {
        const response = await fetch(url, { ...init, signal: stop.signal });
        const { ok, status } = response;
        // A good answer that isn't JSON didn't come from Google, but from a Wi-Fi login page, say.
        const reply = await (ok ? response.json() : response.json().catch(() => null));
        if (status < 500) writing = false;
        return { status, reply };
      } catch {
        throw noAnswer();
      }
    };

    const ask = async <Reply>(url: string, body?: unknown): Promise<Reply> => {
      const pass = await getPass(account);
      let answer = await send(url, pass, body);
      if (answer.status === 401) answer = await send(url, await getPass(account, pass), body);
      if (answer.status >= 500) throw noAnswer();
      if (answer.status >= 300) throw refusal(answer.status, answer.reply);
      return answer.reply as Reply;
    };

    return new Promise((resolve, reject) => {
      const cancel = setTimer(() => {
        reject(noAnswer());
        stop.abort();
      }, LIMIT);
      work(ask).then(resolve, reject).finally(cancel);
    });
  }

  async function readTabs(ask: Ask, { sheetId }: Sheet): Promise<TabIds> {
    const { sheets = [] } = await ask<{ sheets?: { properties: { sheetId: number; title: string } }[] }>(
      `${SHEETS}/${sheetId}?fields=${encodeURIComponent('sheets.properties(sheetId,title)')}`,
    );
    const idOf = (title: string) => sheets.find(({ properties }) => properties.title === title)?.properties.sheetId;
    const tabs = { inspections: idOf('Inspections'), items: idOf('Items') };
    knownTabs.set(sheetId, tabs);
    return tabs;
  }

  /** The first line of each range: its first row, or its first column. */
  async function readLines(ask: Ask, { sheetId }: Sheet, direction: 'ROWS' | 'COLUMNS', ranges: string[]): Promise<string[][]> {
    if (ranges.length === 0) return [];
    const query = [`majorDimension=${direction}`, ...ranges.map((range) => `ranges=${encodeURIComponent(range)}`)].join('&');
    const { valueRanges } = await ask<{ valueRanges: { values?: unknown[][] }[] }>(`${SHEETS}/${sheetId}/values:batchGet?${query}`);
    return valueRanges.map(({ values }) => (values?.[0] ?? []).map(String));
  }

  return {
    read: (sheet) =>
      talk(sheet.account, async (ask): Promise<LogContents> => {
        const [{ trashed }, tabs] = await Promise.all([
          ask<{ trashed?: boolean }>(`${DRIVE}/${sheet.sheetId}?fields=trashed`),
          readTabs(ask, sheet),
        ]);
        // Google still takes rows for a Sheet in the trash, and they vanish when it is emptied.
        if (trashed) throw new SheetsError('sheet_unusable', [], 'It is in the trash.');

        const present = (['inspections', 'items'] as const).filter((tab) => tabs[tab] !== undefined);
        const rows = await readLines(ask, sheet, 'ROWS', present.map((tab) => (tab === 'items' ? 'Items!1:1' : 'Inspections!1:1')));
        const headersOf = (tab: 'inspections' | 'items') => (present.includes(tab) ? rows[present.indexOf(tab)] : null);
        const inspectionsHeaders = headersOf('inspections');

        const wanted = ['entry_id', 'flight_id'].filter((header) => inspectionsHeaders?.includes(header));
        const columns = await readLines(
          ask,
          sheet,
          'COLUMNS',
          wanted.map((header) => {
            const letters = columnLetters((inspectionsHeaders as string[]).indexOf(header));
            return `Inspections!${letters}:${letters}`;
          }),
        );
        const cellsUnder = (header: string) => (columns[wanted.indexOf(header)] ?? []).slice(1);
        return {
          inspectionsHeaders,
          itemsHeaders: headersOf('items'),
          entryIds: cellsUnder('entry_id'),
          flightIds: cellsUnder('flight_id'),
        };
      }),

    append: (sheet, inspection, items) =>
      talk(sheet.account, async (ask) => {
        const tabs = knownTabs.get(sheet.sheetId) ?? (await readTabs(ask, sheet));
        const add = (sheetId: number | undefined, rows: Cell[][]) => ({
          appendCells: { sheetId, fields: 'userEnteredValue', rows: rows.map(rowData) },
        });
        await ask(`${SHEETS}/${sheet.sheetId}:batchUpdate`, { requests: [add(tabs.inspections, [inspection]), add(tabs.items, items)] });
      }),

    list: (account) =>
      talk(account, async (ask) => {
        interface Page {
          nextPageToken?: string;
          files: { id: string; name: string; createdTime: string }[];
        }
        const query = [
          `q=${encodeURIComponent("mimeType='application/vnd.google-apps.spreadsheet' and trashed=false")}`,
          `orderBy=${encodeURIComponent('createdTime desc')}`,
          'pageSize=100',
          `fields=${encodeURIComponent('nextPageToken,files(id,name,createdTime)')}`,
        ].join('&');
        const found: Page['files'] = [];
        let more = '';
        do {
          const { files, nextPageToken } = await ask<Page>(`${DRIVE}?${query}${more}`);
          found.push(...files);
          more = nextPageToken ? `&pageToken=${encodeURIComponent(nextPageToken)}` : '';
        } while (more !== '');
        return found.map(({ id, name, createdTime }) => ({ sheetId: id, name, createdAt: Date.parse(createdTime) }));
      }),

    create: (account) =>
      talk(account, async (ask) => {
        const tab = (title: string, headers: readonly string[]) => ({
          properties: { title, gridProperties: { frozenRowCount: 1 } },
          data: [{ rowData: [rowData(headers)] }],
        });
        const { spreadsheetId } = await ask<{ spreadsheetId: string }>(`${SHEETS}?fields=spreadsheetId`, {
          properties: { title: NEW_SHEET_NAME },
          sheets: [tab('Inspections', INSPECTION_COLUMNS), tab('Items', ITEM_COLUMNS)],
        });
        return { sheetId: spreadsheetId, name: NEW_SHEET_NAME };
      }),
  };
}

/** Text goes in as text, so a note that starts with = never becomes a formula. */
function rowData(cells: readonly Cell[]) {
  return {
    values: cells.map((cell) => {
      if (cell === null || cell === '') return {};
      return { userEnteredValue: typeof cell === 'number' ? { numberValue: cell } : { stringValue: cell } };
    }),
  };
}

/** 0 is A, 25 is Z, 26 is AA. */
function columnLetters(index: number): string {
  const last = String.fromCharCode(65 + (index % 26));
  return index < 26 ? last : columnLetters(Math.floor(index / 26) - 1) + last;
}

/** Drive's error replies. Sheets uses `status` and `details` instead of `errors`. */
interface ErrorReply {
  error?: { message?: string; status?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] };
}

const BUSY = ['rateLimitExceeded', 'userRateLimitExceeded', 'dailyLimitExceeded', 'RESOURCE_EXHAUSTED'];
/** The pilot signed in without allowing the app to use Drive. */
const NOT_GRANTED = ['insufficientPermissions', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT'];

/** What a refusal means. Nothing was written. */
function refusal(status: number, reply: unknown): SheetsError {
  const { message = '', status: name, errors = [], details = [] } = (reply as ErrorReply | null)?.error ?? {};
  const reasons = [name, ...errors.map(({ reason }) => reason), ...details.map(({ reason }) => reason)];
  const gives = (known: string[]) => reasons.some((reason) => reason !== undefined && known.includes(reason));
  if (status === 429 || (status === 403 && gives(BUSY))) return new SheetsError('unavailable');
  if (status === 401 || (status === 403 && gives(NOT_GRANTED))) return new SheetsError('sign_in');
  return new SheetsError('sheet_unusable', [], message);
}
