import { raiseLastNumbers } from '../core/flightId';
import type { Store } from '../storage/store';
import type { GoogleAccount, SignIn } from '../sync/googleAccount';
import type { GoogleSheets, LogSheetFile } from '../sync/sheetsClient';
import { SheetsError } from '../sync/sheetsClient';
import { notStored } from './errorWords';
import type { View } from './session';

interface Parts {
  store: Store;
  client: GoogleSheets;
  google: GoogleAccount;
  view: () => View;
  show: (changes: Partial<View>) => void;
  sync: () => Promise<void>;
}

const MAYBE_MADE = "Google didn't answer, so the new Log Sheet may or may not exist. Look for it in the list before making another.";

/** Signing in to Google and choosing the Log Sheet. Part of the session. */
export function createConnecting({ store, client, google, view, show, sync }: Parts) {
  /** Does one thing at a time, and says what went wrong. */
  async function attempt(work: () => Promise<void>): Promise<void> {
    if (view().busy) return;
    show({ busy: true, problem: null });
    try {
      await work();
    } catch (error) {
      show({ problem: error instanceof SheetsError ? wordsFor(error, view().account) : notStored(error) });
    } finally {
      show({ busy: false });
    }
  }

  async function list(): Promise<void> {
    const { account } = view();
    if (account !== null) show({ choices: await client.list(account) });
  }

  /** Makes it the current Log Sheet, and carries on from the flight numbers in it. */
  function connect(account: string, { sheetId, name }: LogSheetFile, flightIds: string[]): void {
    const { state: before } = view();
    const state = { ...before, lastNumbers: raiseLastNumbers(before.lastNumbers, flightIds) };
    const sheet = { account, sheetId, name };
    store.connect(sheet, state);
    show({ state, sheet, entries: store.entries(), choices: null });
    void sync();
  }

  return {
    /** Signs in, or signs in as someone else. The same account again keeps its Log Sheet. */
    signIn: () =>
      attempt(async () => {
        const result = await google.signIn();
        if (!result.ok) {
          show({ problem: signInWords(result, view().account) });
          // Nothing could sync while Google's screen was open.
          void sync();
          return;
        }
        const { account } = result;
        if (account !== view().account) {
          store.setAccount(account);
          show({ account, sheet: null, choices: null });
        }
        void sync();
        if (view().sheet === null) await list();
      }),

    signOut: () =>
      attempt(async () => {
        await google.signOut();
        store.setAccount(null);
        show({ account: null, sheet: null, choices: null });
        void sync();
      }),

    /** Shows the account's Log Sheets to choose from. */
    listSheets: () => attempt(list),
    stopChoosing: () => show({ choices: null }),

    chooseSheet: (file: LogSheetFile) =>
      attempt(async () => {
        const { account } = view();
        if (account === null) return;
        const { inspectionsHeaders, flightIds } = await client.read({ account, sheetId: file.sheetId });
        if (inspectionsHeaders === null) throw new SheetsError('headers_missing', ['Inspections tab']);
        if (!inspectionsHeaders.includes('flight_id')) throw new SheetsError('headers_missing', ['Inspections: flight_id']);
        connect(account, file, flightIds);
      }),

    makeSheet: () =>
      attempt(async () => {
        const { account } = view();
        if (account === null) return;
        // Shows that Google can be reached, so that a lost reply below is rare.
        await list();
        try {
          connect(account, await client.create(account), []);
        } catch (error) {
          if (!(error instanceof SheetsError) || error.problem !== 'no_reply') throw error;
          // An old list would hide a Sheet that was made after all.
          show({ problem: MAYBE_MADE, choices: null });
          await list().catch(() => {});
        }
      }),
  };
}

function signInWords({ reason, detail }: Extract<SignIn, { ok: false }>, before: string | null): string | null {
  if (reason === 'cancelled') return null;
  if (reason === 'blocked') return "This account's organisation doesn't allow the app. Use another Google account.";
  if (reason === 'no_drive') {
    const wait = before === null ? '' : ` Until then, entries for ${before} wait on this phone.`;
    return `The app needs access to Google Drive for its Log Sheet. Sign in again and tick that box.${wait}`;
  }
  return `Signing in didn't work. Check the connection and try again. (${detail})`;
}

function wordsFor({ problem, missing, detail }: SheetsError, account: string | null): string {
  if (problem === 'sign_in') return `${account} has to sign in again. Tap Switch account and choose it.`;
  if (problem === 'headers_missing') return `That Log Sheet can't be used. It lacks: ${missing.join(', ')}.`;
  if (problem === 'sheet_unusable') return `Google refused that. (${detail || 'No reason given.'})`;
  return "Google can't be reached. Check the connection and try again.";
}
