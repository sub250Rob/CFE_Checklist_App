import { act, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import type { Sheet } from '../../storage/store';
import { openNodeDb } from '../../storage/testing/nodeDb';
import { fakeSheets } from '../../sync/testing/fakeSheets';
import { box, button, checkAll, goTo, MINUTE, NOW, openApp, press, rowNames, SECOND, type, wait, withFakeTime } from '../testing/harness';

withFakeTime();

const lab: Sheet = { account: 'lab', sheetId: 'sheet-lab' };
const MOTORS = 'Motors: no damage';
const lines = (pattern: RegExp) => screen.queryAllByText(pattern).map((line) => line.props.children);

test('the whole flow, then read back in History', async () => {
  const google = fakeSheets();
  google.addSheet(lab);
  const { session, store } = await openApp(openNodeDb(':memory:'), lab, google);
  await press(button('Event 38 E400'));
  await goTo('Payload');
  for (const name of ['Lens clean', 'SD card installed']) await press(box(name));
  await press(box(/^Ambient/));
  await wait(10 * MINUTE);
  await press(box(/^Calibrated/));
  await goTo('Pre-flight');
  for (const name of rowNames()) if (name !== MOTORS) await press(box(name));
  await type('Planned mission time, in minutes', '25');
  await press(button(`Note for ${MOTORS}`));
  await type(`Note: ${MOTORS}`, 'nick on motor 3');
  await type('General notes', 'light wind');
  await press(button('Save'));
  await goTo('Fly');
  await press(box('Armed'));
  await wait(24 * MINUTE + 36 * SECOND);
  await press(button('Landed'));
  await goTo('Post-flight');
  await checkAll();
  await press(button('Save'));
  await goTo('Fly');
  await press(button('New flight'));
  expect(google.inspections(lab).map((row) => [row.phase, row.actual_min])).toEqual([['pre', null], ['post', 24.6]]);
  expect(store.waiting()).toEqual([]);

  await goTo('Setup');
  await press(button('History'));
  await press(button(/^E400-261222-01/));
  expect(screen.getByText('Event 38 E400')).toBeOnTheScreen();
  expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual(['Pre-flight', 'Post-flight']);
  expect(lines(/^Saved/)).toEqual(['Saved 09:10, synced \u2713', 'Saved 09:34, synced \u2713']);
  expect(lines(/^(Planned|Takeoff|Landing|Flight time|Soak done|Calibrated):/)).toEqual([
    'Planned: 25 min',
    'Soak done: 09:10',
    'Calibrated: 09:10',
    'Planned: 25 min',
    'Takeoff: 09:10',
    'Landing: 09:34',
    'Flight time: 24.6 min',
  ]);
  expect(screen.getByText('General notes: light wind')).toBeOnTheScreen();
  expect(screen.getByText(`Not checked: ${MOTORS}`)).toBeOnTheScreen();
  expect(screen.getByText('Note: nick on motor 3')).toBeOnTheScreen();
  expect(screen.getByText('\u2713 Props: no damage, installed properly')).toBeOnTheScreen();
  // Read-only: nothing on the page can be ticked or typed in.
  expect(screen.queryAllByRole('checkbox')).toEqual([]);
  expect(screen.queryByLabelText('General notes')).toBeNull();
  expect(session.view().state.flightId).toBeNull();
});

/** Saves Pre-flight for a new flight of this aircraft. */
const flyWith = async (aircraft: string) => {
  await goTo('Setup');
  await press(button(aircraft));
  await goTo('Pre-flight');
  await checkAll();
  await press(button('Save'));
};

test('flights are listed newest first, with their date and whether they are synced', async () => {
  await openApp();
  await press(button('History'));
  expect(screen.getByText('No saved flights yet.')).toBeOnTheScreen();
  await press(button('Back'));
  await flyWith('Event 38 E400');
  jest.setSystemTime(NOW + 24 * 60 * MINUTE);
  await wait(SECOND);
  await flyWith('DJI M300');
  await goTo('Setup');
  await press(button('History'));
  expect(screen.getAllByRole('button', { name: /261222|261223/ }).map((b) => b.props.accessibilityLabel)).toEqual([
    'M300-261223-01, DJI M300, 09:00, waiting to sync',
    'E400-261222-01, Event 38 E400, Dec 22, 09:00, waiting to sync',
  ]);
});

test('an earlier entry that was replaced says so, and missing times are plain', async () => {
  await openApp();
  await flyWith('Event 38 E400');
  await type('General notes', 'second look');
  await press(button('Save'));
  await goTo('Post-flight');
  await checkAll();
  await press(button('Save'));
  await goTo('Setup');
  await press(button('History'));
  await press(button(/^E400/));
  expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual(['Pre-flight, replaced by a later Save', 'Pre-flight', 'Post-flight']);
  expect(lines(/^(Takeoff|Landing|Flight time|Soak done|Calibrated):/)).toEqual([
    'Soak done: no',
    'Calibrated: no',
    'Soak done: no',
    'Calibrated: no',
    'Takeoff: not recorded',
    'Landing: not recorded',
  ]);
  expect(lines(/^General notes:/)).toEqual(['General notes: second look']);
});

test('the list shows the last Save, and a flight is synced only when all of it is', async () => {
  const google = fakeSheets();
  google.addSheet(lab);
  await openApp(openNodeDb(':memory:'), lab, google);
  await flyWith('Event 38 E400');
  google.setOnline(false);
  await wait(5 * MINUTE);
  await goTo('Post-flight');
  await checkAll();
  await press(button('Save'));
  await goTo('Setup');
  await press(button('History'));
  expect(button('E400-261222-01, Event 38 E400, 09:05, waiting to sync')).toBeOnTheScreen();
  google.setOnline(true);
  await wait(10 * SECOND);
  expect(button('E400-261222-01, Event 38 E400, 09:05, synced \u2713')).toBeOnTheScreen();
});

test('a flight without a planned time does not show one', async () => {
  await openApp();
  await press(button('Event 38 E400'));
  await goTo('Post-flight');
  await checkAll();
  await press(button('Save'));
  await goTo('Setup');
  await press(button('History'));
  await press(button(/^E400/));
  expect(lines(/^Planned/)).toEqual([]);
});

test('a flight on a build profile shows its name', async () => {
  await openApp();
  await press(button('Custom multirotor'));
  await type('Profile name', 'Hex v2');
  await press(button('Save profile'));
  await flyWith('Hex v2 (HEXV)');
  await goTo('Setup');
  await press(button('History'));
  expect(button(/^HEXV-261222-01, Custom multirotor, Hex v2/)).toBeOnTheScreen();
});

test("Back goes from a flight to the list, then to Setup, and so does Android's own back button", async () => {
  let goBack: () => boolean | null | undefined = () => false;
  const remove = jest.fn(() => void (goBack = () => false));
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_name, handler) => {
    goBack = () => handler({} as never);
    return { remove };
  });
  await openApp();
  await flyWith('Event 38 E400');
  await goTo('Setup');
  await press(button('History'));
  await press(button(/^E400/));
  await press(button('Back'));
  expect(button(/^E400/)).toBeOnTheScreen();
  await press(button(/^E400/));
  await act(async () => expect(goBack()).toBe(true));
  expect(button(/^E400/)).toBeOnTheScreen();
  await goTo('Fly');
  await act(async () => expect(goBack()).toBe(false));
  await goTo('Setup');
  await act(async () => expect(goBack()).toBe(true));
  expect(button('History')).toBeOnTheScreen();
  expect(remove).toHaveBeenCalled();
});
