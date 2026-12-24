import { googleSheets } from '../googleSheets';
import type { SheetsError } from '../sheetsClient';

const lab = { account: 'lab@ucsc.edu', sheetId: 'sheet-1' };
const SHEET = 'https://sheets.googleapis.com/v4/spreadsheets/sheet-1';

interface Reply {
  status?: number;
  body?: unknown;
  /** Not JSON, as from a marina's Wi-Fi login page. */
  page?: true;
}
type Answer = Reply | 'offline' | 'silence';
interface Sent {
  url: string;
  method: string;
  pass: string;
  body: unknown;
}

const TABS = { sheets: [{ properties: { sheetId: 0, title: 'Inspections' } }, { properties: { sheetId: 77, title: 'Items' } }] };
const INSPECTIONS = ['entry_id', 'flight_id', 'checked', 'general_notes'];
const ITEMS = ['entry_id', 'note'];

/** Google with one Log Sheet. `answers` replace its usual reply to the requests that contain the key, in order. */
function setUp(answers: Record<string, Answer[]> = {}, headers = { inspections: INSPECTIONS, items: ITEMS }) {
  const sent: Sent[] = [];
  const usual = (url: string): Reply => {
    if (url.includes('fields=trashed')) return { body: { trashed: false } };
    if (url.includes('fields=sheets.properties')) return { body: TABS };
    if (url.includes('1%3A1')) return { body: { valueRanges: [{ values: [headers.inspections] }, { values: [headers.items] }] } };
    if (url.includes('majorDimension=COLUMNS')) {
      return { body: { valueRanges: [{ values: [['entry_id', 'a', 'b']] }, { values: [['flight_id', 'E400-261222-01', 'E400-261222-02']] }] } };
    }
    return { body: {} };
  };
  const fetch = jest.fn(async (url: string, init: RequestInit) => {
    sent.push({
      url: decodeURIComponent(url),
      method: init.method ?? 'GET',
      pass: String((init.headers as Record<string, string>).Authorization),
      body: init.body === undefined ? undefined : JSON.parse(String(init.body)),
    });
    const key = Object.keys(answers).find((part) => decodeURIComponent(url).includes(part));
    const answer = (key !== undefined && answers[key].shift()) || usual(url);
    if (answer === 'offline') throw new TypeError('Network request failed');
    if (answer === 'silence') return new Promise<never>(() => {});
    const { status = 200, body = {}, page } = answer;
    const json = async () => {
      if (page) throw new SyntaxError('Unexpected token <');
      return body;
    };
    return { ok: status < 300, status, json } as Response;
  });
  const getPass = jest.fn(async (_account: string, refused?: string): Promise<string> => (refused === undefined ? 'pass-1' : 'pass-2'));
  const timers: { run: () => void; ms: number; cancelled: boolean }[] = [];
  const client = googleSheets({
    fetch: fetch as unknown as typeof globalThis.fetch,
    getPass,
    setTimer(run, ms) {
      const timer = { run, ms, cancelled: false };
      timers.push(timer);
      return () => void (timer.cancelled = true);
    },
  });
  const writes = () => sent.filter(({ method }) => method === 'POST');
  return { client, sent, writes, getPass, timers };
}

const problemOf = (work: Promise<unknown>) =>
  work.then(
    () => 'none',
    (error: SheetsError) => error.problem,
  );
const settle = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};
const refusal = (status: number, reason: string, message = 'no') => ({
  status,
  body: { error: { code: status, message, errors: [{ domain: 'global', reason, message }] } },
});
const APPEND = ':batchUpdate';

describe('reading a Log Sheet', () => {
  test('gives the headers, entry IDs and flight IDs', async () => {
    const { client, sent } = setUp();
    expect(await client.read(lab)).toEqual({
      inspectionsHeaders: INSPECTIONS,
      itemsHeaders: ITEMS,
      entryIds: ['a', 'b'],
      flightIds: ['E400-261222-01', 'E400-261222-02'],
    });
    expect(sent.map(({ url }) => url)).toEqual([
      'https://www.googleapis.com/drive/v3/files/sheet-1?fields=trashed',
      `${SHEET}?fields=sheets.properties(sheetId,title)`,
      `${SHEET}/values:batchGet?majorDimension=ROWS&ranges=Inspections!1:1&ranges=Items!1:1`,
      `${SHEET}/values:batchGet?majorDimension=COLUMNS&ranges=Inspections!A:A&ranges=Inspections!B:B`,
    ]);
    expect(new Set(sent.map(({ pass, method }) => `${method} ${pass}`))).toEqual(new Set(['GET Bearer pass-1']));
  });

  test('finds the columns wherever the pilot moved them, past Z too', async () => {
    const extra = Array.from({ length: 26 }, (_, i) => `mine ${i}`);
    const { client, sent } = setUp({}, { inspections: [...extra, 'flight_id', 'entry_id'], items: ITEMS });
    await client.read(lab);
    expect(sent[3].url).toContain('ranges=Inspections!AB:AB&ranges=Inspections!AA:AA');
  });

  test('a missing tab is null and is not asked for', async () => {
    const { client, sent } = setUp({
      'sheets.properties': [{ body: { sheets: [{ properties: { sheetId: 5, title: 'Items' } }] } }],
      '1:1': [{ body: { valueRanges: [{ values: [ITEMS] }] } }],
    });
    expect(await client.read(lab)).toEqual({ inspectionsHeaders: null, itemsHeaders: ITEMS, entryIds: [], flightIds: [] });
    expect(sent).toHaveLength(3);
    expect(sent[2].url).not.toContain('Inspections');
  });

  test('a Sheet with neither tab, or with empty ones, is read without failing', async () => {
    const none = setUp({ 'sheets.properties': [{ body: { sheets: [] } }] });
    expect(await none.client.read(lab)).toEqual({ inspectionsHeaders: null, itemsHeaders: null, entryIds: [], flightIds: [] });
    const empty = setUp({ '1:1': [{ body: { valueRanges: [{}, {}] } }] });
    expect(await empty.client.read(lab)).toEqual({ inspectionsHeaders: [], itemsHeaders: [], entryIds: [], flightIds: [] });
    const noRows = setUp({ 'majorDimension=COLUMNS': [{ body: { valueRanges: [{ values: [['entry_id']] }, {}] } }] });
    expect(await noRows.client.read(lab)).toMatchObject({ entryIds: [], flightIds: [] });
  });

  test('one in the trash counts as deleted', async () => {
    const { client } = setUp({ trashed: [{ body: { trashed: true } }] });
    expect(await problemOf(client.read(lab))).toBe('sheet_unusable');
  });
});

describe('adding an entry', () => {
  test('sends both tabs in one request, by tab number', async () => {
    const { client, writes } = setUp();
    await client.read(lab);
    await client.append(lab, ['a', 'E400-261222-01', 24, null], [['a', 'fine'], ['a', '']]);
    expect(writes()).toHaveLength(1);
    expect(writes()[0]).toMatchObject({ url: `${SHEET}:batchUpdate` });
    expect(writes()[0].body).toEqual({
      requests: [
        {
          appendCells: {
            sheetId: 0,
            fields: 'userEnteredValue',
            rows: [
              {
                values: [
                  { userEnteredValue: { stringValue: 'a' } },
                  { userEnteredValue: { stringValue: 'E400-261222-01' } },
                  { userEnteredValue: { numberValue: 24 } },
                  {},
                ],
              },
            ],
          },
        },
        {
          appendCells: {
            sheetId: 77,
            fields: 'userEnteredValue',
            rows: [{ values: [{ userEnteredValue: { stringValue: 'a' } }, { userEnteredValue: { stringValue: 'fine' } }] }, { values: [{ userEnteredValue: { stringValue: 'a' } }, {}] }],
          },
        },
      ],
    });
  });

  test('a note starting with = stays text', async () => {
    const { client, writes } = setUp();
    await client.append(lab, ['=1+1'], [['=HYPERLINK("x")']]);
    expect(JSON.stringify(writes()[0].body)).toContain('{"stringValue":"=1+1"}');
    expect(JSON.stringify(writes()[0].body)).not.toContain('formulaValue');
  });

  test('without a read first, it looks up the tab numbers itself', async () => {
    const { client, sent } = setUp();
    await client.append(lab, ['a'], [['a']]);
    expect(sent.map(({ method }) => method)).toEqual(['GET', 'POST']);
  });
});

describe("what Google's answers mean", () => {
  const unusable = 'sheet_unusable';
  test.each<[string, Answer, string, string]>([
    ['busy', { status: 429 }, 'unavailable', 'unavailable'],
    ['a rate limit sent as 403', refusal(403, 'userRateLimitExceeded'), 'unavailable', 'unavailable'],
    ['a quota sent as 403', { status: 403, body: { error: { status: 'RESOURCE_EXHAUSTED' } } }, 'unavailable', 'unavailable'],
    ['not allowed', refusal(403, 'appNotAuthorizedToFile'), unusable, unusable],
    ['not allowed, without a reason', { status: 403, page: true }, unusable, unusable],
    ['not found', { status: 404, body: { error: { status: 'NOT_FOUND' } } }, unusable, unusable],
    ['rows refused', { status: 400, body: { error: { status: 'INVALID_ARGUMENT' } } }, unusable, unusable],
    ['Drive access never given', refusal(403, 'insufficientPermissions'), 'sign_in', 'sign_in'],
    [
      'Drive access never given, as Sheets says it',
      { status: 403, body: { error: { status: 'PERMISSION_DENIED', details: [{ reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }] } } },
      'sign_in',
      'sign_in',
    ],
    ['a server error', { status: 500 }, 'unavailable', 'no_reply'],
    ['a gateway error', { status: 503, page: true }, 'unavailable', 'no_reply'],
    ['no network', 'offline', 'unavailable', 'no_reply'],
    ['a Wi-Fi login page', { page: true }, 'unavailable', 'no_reply'],
  ])('%s', async (_name, answer, whileReading, whileAdding) => {
    expect(await problemOf(setUp({ 'sheets.properties': [answer] }).client.read(lab))).toBe(whileReading);
    expect(await problemOf(setUp({ [APPEND]: [answer] }).client.append(lab, ['a'], [['a']]))).toBe(whileAdding);
  });

  test("Google's own words are kept, for problems the app has no words for", async () => {
    const { client } = setUp({ files: [refusal(403, 'accessNotConfigured', 'Google Drive API has not been used in project 1')] });
    await expect(client.list('lab@ucsc.edu')).rejects.toMatchObject({ problem: 'sheet_unusable', detail: 'Google Drive API has not been used in project 1' });
  });
});

describe('passes', () => {
  test('a refused pass is replaced once, and the request sent again', async () => {
    const { client, writes, getPass } = setUp({ [APPEND]: [{ status: 401 }] });
    await client.append(lab, ['a'], [['a']]);
    expect(writes().map(({ pass }) => pass)).toEqual(['Bearer pass-1', 'Bearer pass-2']);
    expect(getPass).toHaveBeenLastCalledWith('lab@ucsc.edu', 'pass-1');
  });

  test('a second refusal means signing in again', async () => {
    const { client, writes } = setUp({ [APPEND]: [{ status: 401 }, { status: 401 }] });
    expect(await problemOf(client.append(lab, ['a'], [['a']]))).toBe('sign_in');
    expect(writes()).toHaveLength(2);
  });

  test('an account that is not signed in sends nothing', async () => {
    const { client, sent, getPass } = setUp();
    getPass.mockRejectedValue(Object.assign(new Error(), { problem: 'sign_in' }));
    expect(await problemOf(client.read(lab))).toBe('sign_in');
    expect(sent).toEqual([]);
  });
});

describe('the 30-second limit', () => {
  test('silence while reading is a failure to reach Google', async () => {
    const { client, timers } = setUp({ 'sheets.properties': ['silence'] });
    const result = problemOf(client.read(lab));
    await settle();
    expect(timers).toMatchObject([{ ms: 30_000, cancelled: false }]);
    timers[0].run();
    expect(await result).toBe('unavailable');
  });

  test('silence while adding is a lost reply', async () => {
    const { client, timers } = setUp({ [APPEND]: ['silence'] });
    const result = problemOf(client.append(lab, ['a'], [['a']]));
    await settle();
    timers[0].run();
    expect(await result).toBe('no_reply');
  });

  test('a pass that comes too late is not used, so rows reported as not sent never go out', async () => {
    const { client, timers, getPass, writes } = setUp();
    await client.read(lab);
    let givePass = (_pass: string) => {};
    getPass.mockImplementation(() => new Promise((resolve) => (givePass = resolve)));
    const result = problemOf(client.append(lab, ['a'], [['a']]));
    await settle();
    timers[1].run();
    expect(await result).toBe('unavailable');
    givePass('late');
    await settle();
    expect(writes()).toEqual([]);
  });

  test('while a refused pass is replaced, nothing has been written', async () => {
    const { client, timers, getPass } = setUp({ [APPEND]: [{ status: 401 }] });
    await client.read(lab);
    getPass.mockImplementation((_account, refused) => (refused === undefined ? Promise.resolve('pass-1') : new Promise(() => {})));
    const result = problemOf(client.append(lab, ['a'], [['a']]));
    await settle();
    timers[1].run();
    expect(await result).toBe('unavailable');
  });

  test('is cancelled once Google has answered', async () => {
    const { client, timers } = setUp();
    await client.read(lab);
    await settle();
    expect(timers).toMatchObject([{ cancelled: true }]);
  });
});

describe('Log Sheets in an account', () => {
  test('are listed newest first, over as many pages as it takes', async () => {
    const page = (id: string, nextPageToken?: string) => ({
      body: { nextPageToken, files: [{ id, name: `Log ${id}`, createdTime: '2026-12-22T17:00:00.000Z' }] },
    });
    const { client, sent } = setUp({ 'v3/files?': [page('new', 'more'), page('old')] });
    const createdAt = Date.parse('2026-12-22T17:00:00Z');
    expect(await client.list('lab@ucsc.edu')).toEqual([
      { sheetId: 'new', name: 'Log new', createdAt },
      { sheetId: 'old', name: 'Log old', createdAt },
    ]);
    expect(sent[0].url).toBe(
      "https://www.googleapis.com/drive/v3/files?q=mimeType='application/vnd.google-apps.spreadsheet' and trashed=false" +
        '&orderBy=createdTime desc&pageSize=100&fields=nextPageToken,files(id,name,createdTime)',
    );
    expect(sent[1].url).toBe(`${sent[0].url}&pageToken=more`);
  });

  test('a new one has both tabs and every header the app writes', async () => {
    const { client, sent } = setUp({ 'v4/spreadsheets?': [{ body: { spreadsheetId: 'made' } }] });
    expect(await client.create('lab@ucsc.edu')).toEqual({ sheetId: 'made', name: 'Calypso flight log' });
    expect(sent).toHaveLength(1);
    const { properties, sheets } = sent[0].body as {
      properties: { title: string };
      sheets: { properties: unknown; data: { rowData: { values: { userEnteredValue: { stringValue: string } }[] }[] }[] }[];
    };
    expect(properties.title).toBe('Calypso flight log');
    expect(sheets.map((tab) => tab.properties)).toEqual([
      { title: 'Inspections', gridProperties: { frozenRowCount: 1 } },
      { title: 'Items', gridProperties: { frozenRowCount: 1 } },
    ]);
    const headers = sheets.map((tab) => tab.data[0].rowData[0].values.map((cell) => cell.userEnteredValue.stringValue).join(' '));
    expect(headers).toEqual([
      'entry_id flight_id saved_at aircraft build_profile phase checked total unchecked_items general_notes ' +
        'lens_clean sd_installed soak_start_at soak_end_at calibrated_at planned_min actual_min takeoff_at landing_at',
      'entry_id flight_id item_id group label status note',
    ]);
  });

  test('a lost reply while making one is not taken for a refusal', async () => {
    expect(await problemOf(setUp({ 'v4/spreadsheets?': ['offline'] }).client.create('lab@ucsc.edu'))).toBe('no_reply');
  });
});
