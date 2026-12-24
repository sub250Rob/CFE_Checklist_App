import { googleAccount } from '../googleAccount';

const mockGoogle = {
  configure: jest.fn(),
  signIn: jest.fn(),
  signInSilently: jest.fn(),
  signOut: jest.fn(async () => null),
  getCurrentUser: jest.fn(),
  getTokens: jest.fn(),
  clearCachedAccessToken: jest.fn(async () => null),
};
let mockLoaded = 0;
jest.mock('@react-native-google-signin/google-signin', () => {
  mockLoaded++;
  return { GoogleSignin: mockGoogle };
});

const DRIVE = 'https://www.googleapis.com/auth/drive.file';
const user = (email: string, scopes = ['email', DRIVE]) => ({ user: { email }, scopes });
const success = (email: string, scopes?: string[]) => ({ type: 'success', data: user(email, scopes) });
/** An error as the library words it on an iPhone. */
const phoneError = (code: number, domain: string, words = '') =>
  Object.assign(new Error(`RNGoogleSignIn: Unknown error in google sign in., Error Domain=${domain} Code=${code} "${words}"`), { code: String(code) });

/** A signed-in phone, unless changed. */
beforeEach(() => {
  jest.resetAllMocks();
  mockGoogle.signOut.mockResolvedValue(null);
  mockGoogle.clearCachedAccessToken.mockResolvedValue(null);
  mockGoogle.getCurrentUser.mockReturnValue(user('lab'));
  mockGoogle.getTokens.mockResolvedValue({ accessToken: 'pass', idToken: '' });
});

const open = () => googleAccount('id.apps.googleusercontent.com');

test('without a client ID it says so, and never loads the library, which Expo Go does not have', async () => {
  const account = googleAccount(null);
  expect(account.available).toBe(false);
  await expect(account.getPass('lab')).rejects.toMatchObject({ problem: 'sign_in' });
  expect(await account.signIn()).toMatchObject({ ok: false, reason: 'failed' });
  await account.signOut();
  expect(mockLoaded).toBe(0);
});

test('it asks only for the Sheets the app made', async () => {
  mockGoogle.signIn.mockResolvedValue(success('lab'));
  const account = open();
  await account.signIn();
  await account.getPass('lab');
  expect(mockGoogle.configure.mock.calls).toEqual([[{ iosClientId: 'id.apps.googleusercontent.com', scopes: [DRIVE] }]]);
});

describe('signing in', () => {
  const attempt = async (answer: unknown) => {
    if (answer instanceof Error) mockGoogle.signIn.mockRejectedValue(answer);
    else mockGoogle.signIn.mockResolvedValue(answer);
    return open().signIn();
  };

  test('gives the account', async () => {
    expect(await attempt(success('lab'))).toEqual({ ok: true, account: 'lab' });
  });

  test('cancelled', async () => {
    expect(await attempt({ type: 'cancelled', data: null })).toMatchObject({ ok: false, reason: 'cancelled' });
    expect(mockGoogle.signOut).not.toHaveBeenCalled();
  });

  test('AC-11.2: blocked by the organisation', async () => {
    const policy = phoneError(-1, 'com.google.GIDSignIn', 'admin_policy_enforced');
    expect(await attempt(policy)).toMatchObject({ ok: false, reason: 'blocked' });
    expect(await attempt(phoneError(-6, 'com.google.GIDSignIn'))).toMatchObject({ ok: false, reason: 'blocked' });
  });

  test('a server error with the same number as a blocked sign-in is only a failure', async () => {
    expect(await attempt(phoneError(-6, 'org.openid.appauth.general'))).toMatchObject({ ok: false, reason: 'failed' });
  });

  test('without the Drive box ticked, the pilot is signed out again', async () => {
    expect(await attempt(success('lab', ['email']))).toMatchObject({ ok: false, reason: 'no_drive' });
    expect(mockGoogle.signOut).toHaveBeenCalledTimes(1);
  });

  test('any other failure keeps its words', async () => {
    expect(await attempt(new Error('odd'))).toEqual({ ok: false, reason: 'failed', detail: 'odd' });
  });
});

// The library has room for one sign-in. A second one takes the first one's place, and the first never ends.
describe('a sync while the sign-in screen is open', () => {
  test('waits for later and leaves the library alone', async () => {
    mockGoogle.getCurrentUser.mockReturnValue(null);
    let finish = (_answer: unknown) => {};
    mockGoogle.signIn.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const account = open();
    const signingIn = account.signIn();
    await expect(account.getPass('lab')).rejects.toMatchObject({ problem: 'unavailable' });
    expect(mockGoogle.signInSilently).not.toHaveBeenCalled();
    finish(success('lab'));
    expect(await signingIn).toEqual({ ok: true, account: 'lab' });
    mockGoogle.getCurrentUser.mockReturnValue(user('lab'));
    expect(await account.getPass('lab')).toBe('pass');
  });

  test('also works again after a sign-in that failed', async () => {
    mockGoogle.signIn.mockRejectedValue(new Error('odd'));
    const account = open();
    await account.signIn();
    expect(await account.getPass('lab')).toBe('pass');
  });

  test.each(['works', 'fails'])('one already picking up the earlier sign-in ends first, whether it %s', async (how) => {
    mockGoogle.getCurrentUser.mockReturnValue(null);
    let finish = () => {};
    mockGoogle.signInSilently.mockReturnValue(
      new Promise((resolve, reject) => (finish = () => (how === 'works' ? resolve(success('lab')) : reject(new Error('no signal'))))),
    );
    mockGoogle.signIn.mockResolvedValue(success('personal'));
    const account = open();
    const pass = account.getPass('lab').catch(() => {});
    const signingIn = account.signIn();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockGoogle.signIn).not.toHaveBeenCalled();
    finish();
    expect(await signingIn).toEqual({ ok: true, account: 'personal' });
    await pass;
  });
});

describe('a pass', () => {
  test('for the account signed in', async () => {
    expect(await open().getPass('lab')).toBe('pass');
    expect(mockGoogle.signInSilently).not.toHaveBeenCalled();
  });

  test('after a restart the earlier sign-in is picked up, once for requests at the same time', async () => {
    mockGoogle.getCurrentUser.mockReturnValue(null);
    mockGoogle.signInSilently.mockImplementation(async () => {
      await Promise.resolve();
      mockGoogle.getCurrentUser.mockReturnValue(user('lab'));
      return success('lab');
    });
    const account = open();
    expect(await Promise.all([account.getPass('lab'), account.getPass('lab')])).toEqual(['pass', 'pass']);
    expect(mockGoogle.signInSilently).toHaveBeenCalledTimes(1);
  });

  test('is refused for another account, before or while it is fetched', async () => {
    await expect(open().getPass('personal')).rejects.toMatchObject({ problem: 'sign_in' });
    mockGoogle.getTokens.mockImplementation(async () => {
      mockGoogle.getCurrentUser.mockReturnValue(user('personal'));
      return { accessToken: 'personal pass' };
    });
    await expect(open().getPass('lab')).rejects.toMatchObject({ problem: 'sign_in' });
  });

  test('is refused when nobody is signed in', async () => {
    mockGoogle.getCurrentUser.mockReturnValue(null);
    mockGoogle.signInSilently.mockResolvedValue({ type: 'noSavedCredentialFound', data: null });
    await expect(open().getPass('lab')).rejects.toMatchObject({ problem: 'sign_in' });
  });

  test.each<[string, Error, string]>([
    ['no signal', phoneError(-1009, 'NSURLErrorDomain'), 'unavailable'],
    ['no signal, numbered like a cancelled sign-in', phoneError(-5, 'org.openid.appauth.general'), 'unavailable'],
    ['a locked keychain', phoneError(-2, 'com.google.GIDSignIn'), 'unavailable'],
    ['access taken away', phoneError(-10, 'org.openid.appauth.oauth_token'), 'sign_in'],
    ['an expired sign-in', phoneError(-10, 'com.google.GIDSignIn'), 'sign_in'],
  ])('%s', async (_name, error, problem) => {
    mockGoogle.getTokens.mockRejectedValue(error);
    await expect(open().getPass('lab')).rejects.toMatchObject({ problem });
    mockGoogle.getCurrentUser.mockReturnValue(null);
    mockGoogle.signInSilently.mockRejectedValue(error);
    await expect(open().getPass('lab')).rejects.toMatchObject({ problem });
  });

  test('a failed pick-up is tried again next time', async () => {
    mockGoogle.getCurrentUser.mockReturnValue(null);
    mockGoogle.signInSilently.mockRejectedValue(phoneError(-1009, 'NSURLErrorDomain'));
    const account = open();
    await account.getPass('lab').catch(() => {});
    await account.getPass('lab').catch(() => {});
    expect(mockGoogle.signInSilently).toHaveBeenCalledTimes(2);
  });

  test('one that Google refused is dropped first', async () => {
    await open().getPass('lab', 'old');
    expect(mockGoogle.clearCachedAccessToken).toHaveBeenCalledWith('old');
  });
});
