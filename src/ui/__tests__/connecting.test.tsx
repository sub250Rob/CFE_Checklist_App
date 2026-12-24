import { act, screen } from '@testing-library/react-native';

import type { Sheet } from '../../storage/store';
import { openNodeDb } from '../../storage/testing/nodeDb';
import { fakeAccount } from '../../sync/testing/fakeAccount';
import { fakeSheets } from '../../sync/testing/fakeSheets';
import { button, checkAll, goTo, openApp, press, withFakeTime } from '../testing/harness';

withFakeTime();

const lab: Sheet = { account: 'lab', sheetId: 'sheet-lab' };
const mine: Sheet = { account: 'personal', sheetId: 'sheet-mine' };
const noButton = (name: string) => expect(screen.queryByRole('button', { name })).toBeNull();
const shown = (text: string | RegExp) => expect(screen.getByText(text)).toBeOnTheScreen();

const savePreFlight = async () => {
  await goTo('Pre-flight');
  await checkAll();
  await press(button('Save'));
  await goTo('Setup');
};
/** A flight ID already in a Log Sheet, from before a reinstall. */
const logged = (google: ReturnType<typeof fakeSheets>, sheet: Sheet, flightId: string) =>
  google.client.append(sheet, ['old-entry', flightId], [['old-entry', flightId]]);

/** A phone with an E400 chosen, and Google letting through only the account signed in. */
const start = async ({ connected, db = openNodeDb(':memory:') }: { connected?: Sheet; db?: ReturnType<typeof openNodeDb> } = {}) => {
  const google = fakeSheets();
  google.addSheet(lab);
  google.addSheet(mine);
  const account = fakeAccount(connected?.account);
  const app = await openApp(db, connected, google, account);
  google.onlyFor(account.signedIn);
  await press(button('Event 38 E400'));
  return app;
};
const signIn = async (app: Awaited<ReturnType<typeof start>>, as: string) => {
  app.account.willSignIn(as);
  await press(button(screen.queryByRole('button', { name: 'Sign in with Google' }) ? 'Sign in with Google' : 'Switch account'));
};
const LAB_CHOICE = 'Calypso flight log, made Dec 20, 09:00';

describe('connecting a Log Sheet', () => {
  test('AC-11.3: signing in offers the Sheets of that account only, and choosing one adds rows after the old ones', async () => {
    const app = await start();
    shown('Log Sheet: not connected');
    await signIn(app, 'lab');
    shown('Google account: lab');
    shown('Log Sheet: not connected');
    expect(screen.getAllByRole('button', { name: LAB_CHOICE })).toHaveLength(1);
    await logged(app.google, lab, 'E400-261221-04');
    const before = app.google.inspections(lab);

    await press(button(LAB_CHOICE));
    shown('Log Sheet: Calypso flight log');
    await savePreFlight();
    const after = app.google.inspections(lab);
    expect(after.slice(0, -1)).toEqual(before);
    expect(after.at(-1)).toMatchObject({ flight_id: 'E400-261222-01', phase: 'pre' });
  });

  test('AC-11.6: the flight numbers carry on from the Sheet, for the flight on screen too', async () => {
    const app = await start();
    shown('E400-261222-01');
    await signIn(app, 'lab');
    await logged(app.google, lab, 'E400-261222-02');
    await press(button(LAB_CHOICE));
    shown('E400-261222-03');
    expect(app.store.load().state.lastNumbers).toEqual({ 'E400-261222': 2 });
  });

  test('AC-11.6: an ID already in use on the phone does not change', async () => {
    const app = await start();
    await savePreFlight();
    await signIn(app, 'lab');
    await logged(app.google, lab, 'E400-261222-05');
    await press(button(LAB_CHOICE));
    shown('E400-261222-01');
    await press(button('New flight'));
    shown('E400-261222-06');
  });

  test('AC-11.4: entries saved before go to the first Sheet connected', async () => {
    const app = await start();
    await savePreFlight();
    shown('1 entry waiting to sync');
    await signIn(app, 'lab');
    await press(button(LAB_CHOICE));
    shown('Nothing waiting to sync');
    expect(app.google.inspections(lab)).toHaveLength(1);
  });

  test('entries it was just given count as waiting for this account', async () => {
    const app = await start();
    await savePreFlight();
    await signIn(app, 'lab');
    app.google.failAppends('before_write');
    await press(button(LAB_CHOICE));
    shown('1 entry waiting to sync');
    await press(button('Sign out'));
    shown(/^1 entry for lab not synced yet/);
  });

  test('an account without one can have one made', async () => {
    const app = await start();
    await signIn(app, 'new');
    shown('This account has no Log Sheet yet.');
    await press(button('Make a new Log Sheet'));
    shown('Log Sheet: Calypso flight log');
    await savePreFlight();
    expect(app.google.inspections({ account: 'new', sheetId: 'made-1' })).toHaveLength(1);
  });

  test('is remembered after a restart, account and all', async () => {
    const app = await start();
    await signIn(app, 'lab');
    await press(button(LAB_CHOICE));
    await app.close();
    await openApp(app.db, undefined, app.google, app.account);
    shown('Log Sheet: Calypso flight log');
    shown('Google account: lab');
    await savePreFlight();
    expect(app.google.inspections(lab)).toHaveLength(1);
  });

  test('changing it lists them again, and Cancel changes nothing', async () => {
    const app = await start({ connected: lab });
    app.google.addSheet({ account: 'lab', sheetId: 'second' }, undefined, undefined, 'Second log');
    await press(button('Change Log Sheet'));
    await press(button('Cancel'));
    shown('Log Sheet: Calypso flight log');
    await press(button('Change Log Sheet'));
    await press(button('Second log, made Dec 20, 09:00'));
    shown('Log Sheet: Second log');
    noButton('Cancel');
  });
});

describe('when connecting fails, nothing is connected and the reason is given', () => {
  const failing = async () => {
    const app = await start();
    await signIn(app, 'lab');
    return app;
  };
  const notConnected = (app: Awaited<ReturnType<typeof start>>) => {
    shown('Log Sheet: not connected');
    expect(app.store.connection().sheet).toBeNull();
  };

  test('no signal while reading the flight numbers', async () => {
    const app = await failing();
    app.google.setOnline(false);
    await press(button(LAB_CHOICE));
    expect(screen.getByRole('alert')).toHaveTextContent(/^Google can't be reached/);
    notConnected(app);
    app.google.setOnline(true);
    await press(button(LAB_CHOICE));
    shown('Log Sheet: Calypso flight log');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test.each([
    ['the Inspections tab is gone', null, 'Inspections tab'],
    ['the flight_id column is gone', ['entry_id'], 'Inspections: flight_id'],
  ])('%s', async (_name, headers, missing) => {
    const app = await failing();
    app.google.addSheet(lab, headers);
    await press(button(LAB_CHOICE));
    expect(screen.getByRole('alert')).toHaveTextContent(`That Log Sheet can't be used. It lacks: ${missing}.`);
    notConnected(app);
  });

  test('the Sheet was deleted meanwhile', async () => {
    const app = await failing();
    app.google.removeSheet(lab);
    await press(button(LAB_CHOICE));
    expect(screen.getByRole('alert')).toHaveTextContent(/^Google refused that/);
    notConnected(app);
  });

  test('the phone cannot store it', async () => {
    const app = await failing();
    app.db.exec("CREATE TRIGGER full BEFORE INSERT ON connection BEGIN SELECT RAISE(ABORT, 'full'); END");
    await press(button(LAB_CHOICE));
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn't store that/);
    notConnected(app);
  });

  test('no signal while making one: nothing was made, so there is nothing to look for', async () => {
    const app = await start();
    await signIn(app, 'new');
    app.google.setOnline(false);
    await press(button('Make a new Log Sheet'));
    expect(screen.getByRole('alert')).toHaveTextContent(/^Google can't be reached/);
    expect(app.google.calls).not.toContain('create new');
    expect(button('Make a new Log Sheet')).toBeOnTheScreen();
    notConnected(app);
  });

  test('a lost reply while making one lists them again instead of making a second', async () => {
    const app = await start();
    await signIn(app, 'new');
    app.google.failAppends('after_write');
    await press(button('Make a new Log Sheet'));
    expect(screen.getByRole('alert')).toHaveTextContent(/may or may not exist/);
    notConnected(app);
    expect(app.google.calls.filter((call) => call === 'create new')).toHaveLength(1);
    await press(button(LAB_CHOICE));
    expect(app.store.connection().sheet).toMatchObject({ sheetId: 'made-1' });
  });
});

describe('two accounts', () => {
  test("AC-11.1: new entries go to the new account's Sheet, and the first one's go when it signs in again", async () => {
    const app = await start({ connected: lab });
    app.google.setOnline(false);
    await savePreFlight();
    await press(button('Switch account'));
    shown('1 entry for lab not synced yet. They stay on this phone until lab signs in again.');
    await press(button('Cancel'));
    shown('Google account: lab');

    app.google.setOnline(true);
    app.account.willSignIn('personal');
    await press(button('Switch account'));
    await press(screen.getAllByRole('button', { name: 'Switch account' }).at(-1)!);
    shown('Google account: personal');
    shown('1 entry is stuck. lab has to sign in again.');
    await press(button(LAB_CHOICE));
    await press(button('New flight'));
    await savePreFlight();
    expect(app.google.inspections(mine).map((row) => row.flight_id)).toEqual(['E400-261222-02']);
    expect(app.google.inspections(lab)).toEqual([]);

    await signIn(app, 'lab');
    expect(app.google.inspections(lab).map((row) => row.flight_id)).toEqual(['E400-261222-01']);
    expect(app.google.inspections(mine)).toHaveLength(1);
    shown('Nothing waiting to sync');
  });

  test('switching with nothing waiting does not ask', async () => {
    const app = await start({ connected: lab });
    await signIn(app, 'personal');
    shown('Google account: personal');
    shown('Log Sheet: not connected');
  });

  test.each([
    ['cancelled', null],
    ['blocked', /organisation doesn't allow the app/],
    ['failed', /didn't work.*\(odd\)/],
  ] as const)('AC-11.2: a sign-in that is %s leaves the other account as it was', async (reason, words) => {
    const app = await start({ connected: lab });
    app.account.willFail(reason, 'odd');
    await press(button('Switch account'));
    if (words === null) expect(screen.queryByRole('alert')).toBeNull();
    else expect(screen.getByRole('alert')).toHaveTextContent(words);
    shown('Google account: lab');
    shown('Log Sheet: Calypso flight log');
    await savePreFlight();
    expect(app.google.inspections(lab)).toHaveLength(1);
  });

  test('AC-11.2: without the Drive box ticked, the first account is signed out too, and the app says so', async () => {
    const app = await start({ connected: lab });
    app.google.setOnline(false);
    await savePreFlight();
    app.google.setOnline(true);
    app.account.willFail('no_drive');
    await press(button('Switch account'));
    await press(screen.getAllByRole('button', { name: 'Switch account' }).at(-1)!);
    shown(/needs access to Google Drive.*Until then, entries for lab wait on this phone/);
    shown('1 entry is stuck. lab has to sign in again.');
    app.account.willSignIn('lab');
    await press(button('Sign in again'));
    expect(app.google.inspections(lab)).toHaveLength(1);
    shown('Log Sheet: Calypso flight log');
  });

  test('signing out keeps every entry, and later ones wait for the next Sheet', async () => {
    const app = await start({ connected: lab });
    app.google.setOnline(false);
    await savePreFlight();
    await press(button('Sign out'));
    await press(screen.getAllByRole('button', { name: 'Sign out' }).at(-1)!);
    app.google.setOnline(true);
    await act(async () => app.session.sync());
    shown('1 entry is stuck. lab has to sign in again.');
    shown('Log Sheet: not connected');
    await press(button('New flight'));
    await savePreFlight();
    expect(app.store.entries().map((stored) => stored.sheet)).toEqual([lab, null]);
  });

  test('listing Log Sheets with an account Google no longer accepts says how to sign in again', async () => {
    const app = await start({ connected: lab });
    await app.account.google.signOut();
    await press(button('Change Log Sheet'));
    expect(screen.getByRole('alert')).toHaveTextContent('lab has to sign in again. Tap Switch account and choose it.');
    shown('Log Sheet: Calypso flight log');
  });

  test('an account Google no longer accepts can sign in again and keeps its Log Sheet', async () => {
    const app = await start({ connected: lab });
    await app.account.google.signOut();
    noButton('Sign in again');
    await savePreFlight();
    shown('1 entry is stuck. lab has to sign in again.');
    app.account.willSignIn('lab');
    await press(button('Sign in again'));
    shown('Nothing waiting to sync');
    shown('Log Sheet: Calypso flight log');
    noButton('Sign in again');
  });
});

test('a deleted Log Sheet is no reason to sign in again', async () => {
  const app = await start({ connected: lab });
  app.google.removeSheet(lab);
  await savePreFlight();
  shown(/^1 entry is stuck. Its Log Sheet \(lab\) was deleted/);
  noButton('Sign in again');
});

test('while Google is busy with one thing, no other can start', async () => {
  const app = await start({ connected: lab });
  let finish = () => {};
  jest.spyOn(app.account.google, 'signIn').mockImplementation(
    () => new Promise((resolve) => (finish = () => resolve({ ok: false, reason: 'cancelled', detail: '' }))),
  );
  await press(button('Switch account'));
  shown('Waiting for Google...');
  noButton('Sign out');
  await act(async () => app.session.signOut());
  shown('Google account: lab');
  await act(async () => finish());
  expect(button('Sign out')).toBeOnTheScreen();
});

test('a copy of the app without a Google client ID says so and offers no sign-in', async () => {
  const account = fakeAccount();
  account.google.available = false;
  await openApp(undefined, null, undefined, account);
  shown('Google sign-in is not set up in this copy of the app yet.');
  noButton('Sign in with Google');
});
