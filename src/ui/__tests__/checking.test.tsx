import { screen } from '@testing-library/react-native';

import { box, button, goTo, openApp, press, rowNames, tab, withFakeTime } from '../testing/harness';

withFakeTime();

test('AC-5.1: choosing an aircraft shows its flight ID and exactly its rows', async () => {
  await openApp();
  await press(button('Event 38 E400'));
  expect(screen.getByText('E400-261222-01')).toBeOnTheScreen();
  expect(button('Event 38 E400')).toBeSelected();
  await goTo('Pre-flight');
  expect(screen.getByText('E400-261222-01')).toBeOnTheScreen();
  // One more row is the planned time, which is typed in.
  expect(rowNames()).toHaveLength(23);
  expect(screen.getByLabelText('Planned mission time, in minutes')).toBeOnTheScreen();
  expect(rowNames()).toContain('E400 command link connected to GCS');
  await goTo('Setup');
  await press(button('DJI M300'));
  await goTo('Pre-flight');
  expect(rowNames()).toHaveLength(20);
  expect(rowNames()).not.toContain('Flotation installed and intact');
});

test('with no aircraft chosen, the other tabs say so', async () => {
  await openApp();
  await goTo('Pre-flight');
  expect(screen.getByText('Choose an aircraft on Setup first.')).toBeOnTheScreen();
  await goTo('Payload');
  expect(screen.getByText('Choose an aircraft on Setup first.')).toBeOnTheScreen();
  expect(screen.queryAllByRole('checkbox')).toEqual([]);
});

test('AC-4.1: tapping a row checks it, tapping again clears it, and the badge follows', async () => {
  await openApp();
  await press(button('Event 38 E400'));
  await goTo('Pre-flight');
  await press(box(/^Props/));
  expect(box(/^Props/)).toBeChecked();
  expect(tab('Pre-flight 1/24')).toBeSelected();
  await press(box(/^Props/));
  expect(box(/^Props/)).not.toBeChecked();
  expect(tab('Pre-flight 0/24')).toBeOnTheScreen();
});

test('rows are under their group headers', async () => {
  await openApp();
  await press(button('Event 38 E400'));
  await goTo('Pre-flight');
  expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual([
    'Airframe', 'Power', 'Recovery', 'Links', 'Navigation', 'Health', 'Plan',
  ]);
});

test('closing and reopening the app brings everything back', async () => {
  const { db, close } = await openApp();
  await press(button('Event 38 E400'));
  await goTo('Pre-flight');
  await press(box(/^Props/));
  await close();
  await openApp(db);
  expect(screen.getByText('E400-261222-01')).toBeOnTheScreen();
  await goTo('Pre-flight');
  expect(box(/^Props/)).toBeChecked();
});

test('a change that cannot be stored is not shown as done, and the problem stays until one works', async () => {
  const { db } = await openApp();
  await press(button('Event 38 E400'));
  await goTo('Pre-flight');
  db.exec('ALTER TABLE state RENAME TO broken');
  await press(box(/^Props/));
  expect(box(/^Props/)).not.toBeChecked();
  expect(screen.getAllByRole('alert')[0]).toHaveTextContent(/^The phone couldn't store that/);
  db.exec('ALTER TABLE broken RENAME TO state');
  await press(box(/^Props/));
  expect(box(/^Props/)).toBeChecked();
  expect(screen.queryByText(/couldn't store/)).toBeNull();
});
