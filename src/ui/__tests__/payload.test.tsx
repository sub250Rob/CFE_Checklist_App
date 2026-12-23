import { screen } from '@testing-library/react-native';

import { box, button, goTo, MINUTE, NOW, openApp, press, rowNames, SECOND, tab, type, wait, withFakeTime } from '../testing/harness';

withFakeTime();

const openPayload = async () => {
  const app = await openApp();
  await press(button('Event 38 E400'));
  await goTo('Payload');
  return app;
};
const SOAK = /^Ambient temperature soak/;
const CALIBRATED = /^Calibrated against/;

test('AC-6.1 and AC-6.2: the soak counts down on the row and the badge, and unlocks the calibration at zero', async () => {
  await openPayload();
  expect(tab('Payload 0/4')).toBeOnTheScreen();
  expect(screen.getByText('Tap to start')).toBeOnTheScreen();
  expect(box(CALIBRATED)).toBeDisabled();
  await press(box(SOAK));
  await wait(2 * MINUTE + 18 * SECOND);
  expect(screen.getByText('7:42 left')).toBeOnTheScreen();
  expect(tab('Payload 7:42')).toBeOnTheScreen();
  expect(tab('Pre-flight 0/24')).toBeOnTheScreen();
  await wait(7 * MINUTE + 41 * SECOND);
  expect(tab('Payload 0:01')).toBeOnTheScreen();
  expect(box(CALIBRATED)).toBeDisabled();
  await wait(SECOND);
  expect(box(SOAK)).toBeChecked();
  expect(screen.getByText('Done at 09:10')).toBeOnTheScreen();
  expect(tab('Payload 1/4')).toBeOnTheScreen();
  await wait(2 * MINUTE);
  await press(box(CALIBRATED));
  expect(box(CALIBRATED)).toBeChecked();
  await wait(5 * MINUTE);
  expect(screen.getByText('Done at 09:12')).toBeOnTheScreen();
});

test('AC-6.3: the countdown is right after closing the app', async () => {
  const { db, close } = await openPayload();
  await press(box(SOAK));
  await close();
  jest.setSystemTime(NOW + 4 * MINUTE);
  await openApp(db);
  expect(tab('Payload 6:00')).toBeOnTheScreen();
});

test('AC-6.4: starting the soak sets the alert, and clearing it cancels the alert', async () => {
  const { notifier } = await openPayload();
  await press(box(SOAK));
  expect(notifier.schedule.mock.calls.map(([, at]) => at)).toEqual([NOW + 10 * MINUTE]);
  await press(button('Reset'));
  await press(button('Erase the soak'));
  expect(notifier.cancel).toHaveBeenCalledTimes(1);
});

test('an alert that cannot be set is reported, and the soak still runs', async () => {
  const { notifier } = await openPayload();
  notifier.schedule.mockRejectedValueOnce(new Error('no'));
  await press(box(SOAK));
  expect(screen.getByRole('alert')).toHaveTextContent('The soak is running, but its alert could not be set. Watch the countdown.');
  expect(tab('Payload 10:00')).toBeOnTheScreen();
});

test('an alert that cannot be cancelled is reported', async () => {
  const { notifier } = await openPayload();
  notifier.cancel.mockRejectedValueOnce(new Error('no'));
  await press(box(SOAK));
  await press(button('Reset'));
  await press(button('Erase the soak'));
  expect(screen.getByRole('alert')).toHaveTextContent('The soak alert could not be cancelled, so it may still sound.');
});

test('D27: Reset asks first once the soak has started, and Cancel keeps it', async () => {
  await openPayload();
  await press(box('Lens clean'));
  await press(button('Reset'));
  expect(box('Lens clean')).not.toBeChecked();

  await press(box(SOAK));
  await press(button('Reset'));
  expect(screen.getByText(/erases the soak and the calibration/)).toBeOnTheScreen();
  await press(button('Cancel'));
  expect(tab('Payload 10:00')).toBeOnTheScreen();
  expect(screen.queryByText(/erases the soak/)).toBeNull();
  await press(button('Reset'));
  await press(button('Erase the soak'));
  expect(tab('Payload 0/4')).toBeOnTheScreen();
  expect(screen.queryByText(/erases the soak/)).toBeNull();
});

test('AC-4.4: Payload Reset leaves Pre-flight alone', async () => {
  await openPayload();
  await press(box('SD card installed'));
  await goTo('Pre-flight');
  await press(box('Motors: no damage'));
  await goTo('Payload');
  await press(button('Reset'));
  expect(tab('Payload 0/4')).toBeOnTheScreen();
  expect(tab('Pre-flight 1/24')).toBeOnTheScreen();
});

test('a soak and calibration from an earlier day show their date', async () => {
  await openPayload();
  await press(box(SOAK));
  await wait(10 * MINUTE);
  jest.setSystemTime(NOW + 24 * 60 * MINUTE);
  await wait(SECOND);
  expect(screen.getByText('Done at Dec 22, 09:10')).toBeOnTheScreen();
});

test('AC-6.8 and AC-6.9: Pre-flight warns about Payload, still saves, and asks for another Save after a late calibration', async () => {
  const { store } = await openPayload();
  await press(box('Lens clean'));
  await press(box('SD card installed'));
  await press(box(SOAK));
  await goTo('Pre-flight');
  expect(screen.getByText('Payload is not finished.')).toBeOnTheScreen();
  for (const name of rowNames()) await press(box(name));
  await type('Planned mission time, in minutes', '25');
  await press(button('Save'));
  expect(store.entries()).toHaveLength(1);

  await wait(10 * MINUTE);
  await goTo('Payload');
  await press(box(CALIBRATED));
  await goTo('Pre-flight');
  expect(screen.queryByText('Payload is not finished.')).toBeNull();
  expect(screen.getByText('The calibration is not in the log yet. Save again to add it.')).toBeOnTheScreen();
  expect(button('Reset')).toBeEnabled();
  await press(button('Save'));
  expect(screen.queryByText(/not in the log yet/)).toBeNull();
  expect(store.entries()[1].entry.payloadTimes?.calibratedAt).toBe(NOW + 10 * MINUTE);
});
