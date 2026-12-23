import { screen } from '@testing-library/react-native';

import { box, button, checkAll, goTo, MINUTE, NOW, openApp, press, rowNames, SECOND, tab, wait, withFakeTime } from '../testing/harness';
import { CREAM, GOLD } from '../theme';

withFakeTime();

const start = async () => {
  const app = await openApp();
  await press(button('Event 38 E400'));
  return app;
};
const savePreFlight = async () => {
  await goTo('Pre-flight');
  await checkAll();
  await press(button('Save'));
};
const NOT_SAVED = 'Pre-flight is not saved yet.';
const MISSING = 'The takeoff or landing time is missing.';
const NOT_LOGGED = 'The flight times are not in the log yet. Save again to add them.';

test('AC-8.1, 8.2 and 8.5: Armed starts the timer, it shows when it runs past the plan, and Landed stops it', async () => {
  await start();
  await savePreFlight();
  await goTo('Fly');
  expect(screen.getByText('0:00')).toBeOnTheScreen();
  expect(screen.getByText('of 25:00 planned')).toBeOnTheScreen();
  expect(button('Landed')).toBeDisabled();
  await press(box('Armed'));
  await wait(18 * MINUTE + 24 * SECOND);
  expect(screen.getByText('18:24')).toBeOnTheScreen();
  expect(screen.getByText('Takeoff 09:00')).toBeOnTheScreen();
  await wait(6 * MINUTE + 36 * SECOND);
  expect(screen.getByText('of 25:00 planned')).toBeOnTheScreen();
  expect(screen.getByText('25:00')).toHaveStyle({ color: CREAM });
  await wait(SECOND);
  expect(screen.getByText('25:01')).toHaveStyle({ color: GOLD });
  expect(screen.getByText('past the planned 25:00')).toBeOnTheScreen();
  await press(button('Landed'));
  await wait(5 * MINUTE);
  expect(screen.getByText('25:01')).toBeOnTheScreen();
  expect(screen.getByText('Landed 09:25')).toBeOnTheScreen();
  await press(button('Undo landed'));
  expect(screen.getByText('30:01')).toBeOnTheScreen();
});

test('AC-8.4: Fly warns while Pre-flight is unsaved, and Armed still works', async () => {
  await start();
  await goTo('Fly');
  expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
  expect(screen.getByText('no planned time')).toBeOnTheScreen();
  await press(box('Armed'));
  expect(box('Armed')).toBeChecked();
  await savePreFlight();
  await goTo('Fly');
  expect(screen.queryByText(NOT_SAVED)).toBeNull();
});

test('AC-8.8: unchecking Armed and Fly Reset ask before erasing times that are not logged', async () => {
  await start();
  await goTo('Fly');
  await press(button('Reset'));
  expect(screen.queryByText(/not in the log/)).toBeNull();
  await press(box('Armed'));
  await press(box('Armed'));
  await press(button('Cancel'));
  expect(box('Armed')).toBeChecked();
  await press(box('Armed'));
  await press(button('Erase the times'));
  expect(box('Armed')).not.toBeChecked();
  await press(box('Armed'));
  await press(button('Reset'));
  await press(button('Cancel'));
  expect(box('Armed')).toBeChecked();
  await press(button('Reset'));
  await press(button('Erase the times'));
  expect(tab('Fly 0/1')).toBeOnTheScreen();
});

test('AC-8.9: Post-flight warns about missing times and still saves; a late Landed can be saved again', async () => {
  const { store } = await start();
  await goTo('Post-flight');
  expect(screen.getByText(MISSING)).toBeOnTheScreen();
  await goTo('Fly');
  await press(box('Armed'));
  await goTo('Post-flight');
  await checkAll();
  await press(button('Save'));
  expect(store.entries()).toHaveLength(1);
  await wait(10 * MINUTE);
  await goTo('Fly');
  await press(button('Landed'));
  await goTo('Post-flight');
  expect(screen.queryByText(MISSING)).toBeNull();
  expect(screen.getByText(NOT_LOGGED)).toBeOnTheScreen();
  await press(button('Save'));
  expect(screen.queryByText(NOT_LOGGED)).toBeNull();
  expect(store.entries()[1].entry.flightTimes).toEqual({ takeoffAt: NOW, landingAt: NOW + 10 * MINUTE });
});

test('AC-8.10: once a landing is logged, Fly offers New flight instead of Armed', async () => {
  await start();
  await savePreFlight();
  await goTo('Fly');
  await press(box('Armed'));
  await press(button('Landed'));
  await goTo('Post-flight');
  await checkAll();
  await press(button('Save'));
  await goTo('Fly');
  expect(screen.queryByRole('checkbox', { name: 'Armed' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Undo landed' })).toBeNull();
  await press(button('New flight'));
  expect(box('Armed')).not.toBeChecked();
  await goTo('Setup');
  expect(screen.getByText('E400-261222-02')).toBeOnTheScreen();
});

test('New flight on Fly asks first too', async () => {
  await start();
  await goTo('Fly');
  await press(box('Armed'));
  await press(button('Landed'));
  await goTo('Post-flight');
  await checkAll();
  await press(button('Save'));
  await goTo('Pre-flight');
  await press(box('Motors: no damage'));
  await goTo('Fly');
  await press(button('New flight'));
  await press(button('Clear and start new flight'));
  expect(tab('Pre-flight 0/24')).toBeOnTheScreen();
});

test('AC-8.6 and 8.7: Flying again hides the cleaning and packing rows until the next flight', async () => {
  await start();
  await goTo('Post-flight');
  expect(rowNames()).toHaveLength(4);
  await press(screen.getByRole('switch', { name: 'Flying again after a battery swap' }));
  expect(rowNames()).toEqual(['Disarm confirmed', 'Airframe and props inspected']);
  expect(screen.getByRole('switch', { name: /^Flying again/ })).toBeChecked();
  expect(tab('Post-flight 0/2')).toBeOnTheScreen();
  await checkAll();
  await press(button('Save'));
  expect(screen.getByText(/^Saved 09:00/)).toBeOnTheScreen();
  await goTo('Setup');
  await press(button('New flight'));
  await goTo('Post-flight');
  expect(rowNames()).toHaveLength(4);
  expect(screen.getByRole('switch', { name: /^Flying again/ })).not.toBeChecked();
});

test('Flying again is only on Post-flight', async () => {
  await start();
  await goTo('Pre-flight');
  expect(screen.queryByRole('switch')).toBeNull();
});

test('with no aircraft chosen, Fly and Post-flight say so', async () => {
  await openApp();
  await goTo('Fly');
  expect(screen.getByText('Choose an aircraft on Setup first.')).toBeOnTheScreen();
  await goTo('Post-flight');
  expect(screen.getByText('Choose an aircraft on Setup first.')).toBeOnTheScreen();
});
