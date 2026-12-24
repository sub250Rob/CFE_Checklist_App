import { act, screen } from '@testing-library/react-native';

import type { Sheet } from '../../storage/store';
import { fakeSheets } from '../../sync/testing/fakeSheets';
import { openNodeDb } from '../../storage/testing/nodeDb';
import { button, checkAll, goTo, openApp, press, SECOND, wait, withFakeTime } from '../testing/harness';

withFakeTime();

const lab: Sheet = { account: 'lab', sheetId: 'sheet-lab' };
const fresh: Sheet = { account: 'lab', sheetId: 'sheet-new' };

const savePreFlight = async () => {
  await press(button('Event 38 E400'));
  await goTo('Pre-flight');
  await checkAll();
  await press(button('Save'));
};
const connected = async () => {
  const google = fakeSheets();
  google.addSheet(lab);
  return openApp(openNodeDb(':memory:'), lab, google);
};

test('a saved entry syncs by itself, gets its gold mark, and stops counting as waiting', async () => {
  const { google } = await connected();
  await savePreFlight();
  expect(screen.getByText('Saved 09:00, synced \u2713')).toBeOnTheScreen();
  expect(google.inspections(lab)).toHaveLength(1);
  await goTo('Setup');
  expect(screen.getByText('Log Sheet: Calypso flight log')).toBeOnTheScreen();
  expect(screen.getByText('Google account: lab')).toBeOnTheScreen();
  expect(screen.getByText('Nothing waiting to sync')).toBeOnTheScreen();
});

test('the mark also appears when a retry gets through', async () => {
  const { google } = await connected();
  google.setOnline(false);
  await savePreFlight();
  expect(screen.getByText('Saved 09:00, waiting to sync')).toBeOnTheScreen();
  google.setOnline(true);
  await wait(10 * SECOND);
  expect(screen.getByText('Saved 09:00, synced \u2713')).toBeOnTheScreen();
});

test('a sync the phone cannot carry out is reported', async () => {
  const { session, db } = await openApp();
  db.exec('ALTER TABLE entries RENAME TO broken');
  await act(async () => session.sync());
  expect(screen.getByRole('alert')).toHaveTextContent(/^Sync stopped/);
});

describe('AC-11.5: entries stuck on a Log Sheet that cannot be used', () => {
  /** Two entries saved under a Sheet that is then deleted, and the app reopened with another one. */
  const stuck = async (sheet: Sheet | null = fresh) => {
    const db = openNodeDb(':memory:');
    const offline = fakeSheets();
    offline.setOnline(false);
    const first = await openApp(db, lab, offline);
    await savePreFlight();
    await goTo('Setup');
    await press(button('New flight'));
    await goTo('Pre-flight');
    await checkAll();
    await press(button('Save'));
    await first.close();
    const google = fakeSheets();
    google.addSheet(fresh);
    const app = await openApp(db, sheet, google);
    await act(async () => app.session.sync());
    return app;
  };

  test('are named with the reason, and one button sends them on after asking', async () => {
    const { google, store } = await stuck();
    expect(screen.getByRole('alert')).toHaveTextContent("2 entries are stuck. Their Log Sheet (lab) was deleted, or this account can't change it.");
    expect(screen.getByText('E400-261222-01 Pre-flight, 09:00')).toBeOnTheScreen();
    expect(screen.getByText('E400-261222-02 Pre-flight, 09:00')).toBeOnTheScreen();
    await press(button('Send them to the current Log Sheet'));
    await press(button('Cancel'));
    expect(store.waiting()).toHaveLength(2);
    expect(google.inspections(fresh)).toEqual([]);

    await press(button('Send them to the current Log Sheet'));
    await press(button('Send 2 entries'));
    expect(google.inspections(fresh).map((row) => row.flight_id)).toEqual(['E400-261222-01', 'E400-261222-02']);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Nothing waiting to sync')).toBeOnTheScreen();
  });

  test('are counted apart from entries that are only waiting', async () => {
    const { google } = await stuck();
    google.setOnline(false);
    await press(button('New flight'));
    await goTo('Pre-flight');
    await checkAll();
    google.failAppends('before_write');
    google.setOnline(true);
    await press(button('Save'));
    await goTo('Setup');
    expect(screen.getByText('3 entries waiting to sync')).toBeOnTheScreen();
    expect(screen.getByText(/^2 entries are stuck/)).toBeOnTheScreen();
  });

  test('are shown as stuck again if the new Log Sheet cannot take them either', async () => {
    const { google } = await stuck({ account: 'personal', sheetId: 'sheet-new' });
    google.refuseSignIn('personal');
    await press(button('Send them to the current Log Sheet'));
    await press(button('Send 2 entries'));
    expect(screen.getByRole('alert')).toHaveTextContent('2 entries are stuck. personal has to sign in again.');
  });

  test('can go to the same Log Sheet through another account', async () => {
    await stuck({ account: 'personal', sheetId: 'sheet-lab' });
    expect(button('Send them to the current Log Sheet')).toBeOnTheScreen();
  });

  test('have no button while there is no other Log Sheet to send them to', async () => {
    await stuck(null);
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Send them/ })).toBeNull();
  });

  test('or when the stuck one is the current one', async () => {
    await stuck(lab);
    expect(screen.queryByRole('button', { name: /^Send them/ })).toBeNull();
  });

  test('a move the phone cannot store is reported', async () => {
    const { db } = await stuck();
    await press(button('Send them to the current Log Sheet'));
    db.exec('CREATE TRIGGER no_moves BEFORE UPDATE ON entries BEGIN SELECT RAISE(ABORT, \'full\'); END');
    await press(button('Send 2 entries'));
    expect(screen.getByText(/couldn't store that/)).toBeOnTheScreen();
    expect(screen.getByText(/2 entries are stuck/)).toBeOnTheScreen();
  });
});

test.each([
  ['a refused sign-in', (google: ReturnType<typeof fakeSheets>) => google.refuseSignIn('lab'), '1 entry is stuck. lab has to sign in again.'],
  ['a renamed tab', (google: ReturnType<typeof fakeSheets>) => google.addSheet(lab, null), '1 entry is stuck. Its Log Sheet (lab) lacks: Inspections tab.'],
])('%s is explained', async (_name, breakIt, words) => {
  const { google } = await connected();
  breakIt(google);
  await savePreFlight();
  await goTo('Setup');
  expect(screen.getByRole('alert')).toHaveTextContent(words);
});
