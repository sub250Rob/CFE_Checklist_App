import type { GoogleAccount, SignIn } from '../googleAccount';

/** A stand-in for Google's sign-in screen. Sign-ins are answered in the order given. */
export function fakeAccount(signedIn: string | null = null) {
  const answers: SignIn[] = [];
  const google: GoogleAccount = {
    available: true,
    async signIn() {
      const answer = answers.shift();
      if (!answer) throw new Error('No sign-in was expected');
      if (answer.ok) signedIn = answer.account;
      // The newcomer had taken the first account's place, and is signed out again.
      else if (answer.reason === 'no_drive') signedIn = null;
      return answer;
    },
    signOut: async () => void (signedIn = null),
    getPass: () => Promise.reject(new Error('The fake Sheets need no pass')),
  };
  return {
    google,
    signedIn: () => signedIn,
    /** The pilot will sign in as this account. */
    willSignIn: (account: string) => void answers.push({ ok: true, account }),
    willFail: (reason: Extract<SignIn, { ok: false }>['reason'], detail = '') => void answers.push({ ok: false, reason, detail }),
  };
}
