import type { User } from '@react-native-google-signin/google-signin';

import { SheetsError } from './sheetsClient';

/** The app can see only the files it made itself. Don't widen this. */
const DRIVE_FILE = 'https://www.googleapis.com/auth/drive.file';

export type SignIn =
  | { ok: true; account: string }
  /** `no_drive`: signed in, but without letting the app use Google Drive. */
  | { ok: false; reason: 'cancelled' | 'blocked' | 'no_drive' | 'failed'; detail: string };

/** The one Google account signed in on this phone. An account is named by its email address. */
export interface GoogleAccount {
  /** False in a copy of the app without a Google client ID. */
  available: boolean;
  /** Shows Google's own screen. Replaces the account signed in before. `no_drive` signs both out; other failures change nothing. */
  signIn(): Promise<SignIn>;
  signOut(): Promise<void>;
  /** A pass for requests as this account. `refused` is one Google has just turned down. Fails with a SheetsError. */
  getPass(account: string, refused?: string): Promise<string>;
}

/** The only file that uses the sign-in library. */
export function googleAccount(iosClientId: string | null): GoogleAccount {
  if (iosClientId === null) {
    return {
      available: false,
      signIn: async () => ({ ok: false, reason: 'failed', detail: 'This copy of the app has no Google client ID.' }),
      signOut: async () => {},
      getPass: () => Promise.reject(new SheetsError('sign_in')),
    };
  }

  type Library = (typeof import('@react-native-google-signin/google-signin'))['GoogleSignin'];
  let loaded: Library | null = null;
  const library = (): Library => {
    if (loaded === null) {
      // Loaded on first use, because Expo Go doesn't have it and would stop at an import.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      loaded = require('@react-native-google-signin/google-signin').GoogleSignin as Library;
      loaded.configure({ iosClientId, scopes: [DRIVE_FILE] });
    }
    return loaded;
  };

  /** Picking up the sign-in from before a restart. Shared by requests that need it at the same time. */
  let pickingUp: Promise<User | null> | null = null;
  /** The library has room for one sign-in. Picking up the earlier one meanwhile would leave the new one without an end. */
  let signingIn = false;
  const signedIn = async (): Promise<User | null> => {
    const current = library().getCurrentUser();
    if (current) return current;
    pickingUp ??= library()
      .signInSilently()
      .then(({ data }) => data)
      .finally(() => (pickingUp = null));
    return pickingUp;
  };

  return {
    available: true,

    async signIn() {
      signingIn = true;
      try {
        await pickingUp?.catch(() => {});
        const answer = await library().signIn();
        if (answer.type !== 'success') return { ok: false, reason: 'cancelled', detail: '' };
        const { user, scopes } = answer.data;
        if (scopes.includes(DRIVE_FILE)) return { ok: true, account: user.email };
        await library().signOut();
        return { ok: false, reason: 'no_drive', detail: '' };
      } catch (error) {
        const detail = wordsOf(error);
        return { ok: false, reason: isBlocked(detail) ? 'blocked' : 'failed', detail };
      } finally {
        signingIn = false;
      }
    },

    async signOut() {
      await library().signOut();
    },

    async getPass(account, refused) {
      if (signingIn) throw new SheetsError('unavailable');
      try {
        if ((await signedIn())?.user.email !== account) throw new SheetsError('sign_in');
        if (refused !== undefined) await library().clearCachedAccessToken(refused);
        const { accessToken } = await library().getTokens();
        // The pilot may have switched accounts meanwhile.
        if (library().getCurrentUser()?.user.email !== account) throw new SheetsError('sign_in');
        return accessToken;
      } catch (error) {
        if (error instanceof SheetsError) throw error;
        throw new SheetsError(signInIsOver(wordsOf(error)) ? 'sign_in' : 'unavailable');
      }
    },
  };
}

function wordsOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/*
 * On an iPhone the library passes on errors from three places whose code numbers overlap: -5 is both "cancelled"
 * and "no network". Its message ends with "Error Domain=... Code=...", which tells them apart.
 * Only signIn can't: the library itself turns every -5 into "cancelled", so a signal lost at its very end looks like that.
 */

/** The organisation doesn't allow this app. */
function isBlocked(words: string): boolean {
  return /admin_policy_enforced|org_internal|Domain=com\.google\.GIDSignIn Code=-6\b/.test(words);
}

/** Google, or its library, says this sign-in no longer counts. Anything else, like no signal, may pass. */
function signInIsOver(words: string): boolean {
  return /Domain=org\.openid\.appauth\.oauth_token\b|Domain=com\.google\.GIDSignIn Code=(?!-2\b)/.test(words);
}
