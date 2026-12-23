import { screen } from '@testing-library/react-native';

import { box, button, goTo, openApp, press, rowNames, tab, type, withFakeTime } from '../testing/harness';

withFakeTime();

const id = (text: string) => screen.getByText(text);
const saveAll = async () => {
  await goTo('Pre-flight');
  for (const name of rowNames()) if (!box(name).props.accessibilityState.checked) await press(box(name));
  await type('Planned mission time, in minutes', '25');
  await press(button('Save'));
  await goTo('Setup');
};
const makeHex = async () => {
  await press(button('Custom multirotor'));
  await type('Profile name', 'Hex v2');
  await press(screen.getByRole('switch', { name: 'RFD link' }));
  await press(button('Save profile'));
};

describe('New flight and switching aircraft', () => {
  test('AC-5.8: New flight gives the next ID and clears Pre-flight, but not Payload', async () => {
    await openApp();
    expect(screen.queryByRole('button', { name: 'New flight' })).toBeNull();
    await press(button('Event 38 E400'));
    await goTo('Payload');
    await press(box('Lens clean'));
    await saveAll();
    await press(button('New flight'));
    expect(id('E400-261222-02')).toBeOnTheScreen();
    expect(tab('Pre-flight 0/24')).toBeOnTheScreen();
    expect(tab('Payload 1/4')).toBeOnTheScreen();
  });

  test('AC-5.9: with something unsaved New flight asks first; Cancel changes nothing', async () => {
    await openApp();
    await press(button('Event 38 E400'));
    await goTo('Pre-flight');
    await press(box('Motors: no damage'));
    await goTo('Setup');
    await press(button('New flight'));
    expect(screen.getByText(/isn't saved/)).toBeOnTheScreen();
    await press(button('Cancel'));
    expect(tab('Pre-flight 1/24')).toBeOnTheScreen();
    await press(button('New flight'));
    await press(button('Clear and start new flight'));
    expect(tab('Pre-flight 0/24')).toBeOnTheScreen();
  });

  test('AC-5.9: switching aircraft asks first too, but tapping the chosen one does nothing', async () => {
    await openApp();
    await press(button('Event 38 E400'));
    await goTo('Pre-flight');
    await press(box('Motors: no damage'));
    await goTo('Setup');
    await press(button('Event 38 E400'));
    expect(screen.queryByText(/isn't saved/)).toBeNull();
    await press(button('DJI M300'));
    await press(button('Cancel'));
    expect(id('E400-261222-01')).toBeOnTheScreen();
    await press(button('DJI M300'));
    await press(button('Clear and switch'));
    expect(id('M300-261222-01')).toBeOnTheScreen();
    expect(tab('Pre-flight 0/21')).toBeOnTheScreen();
  });

  test('AC-4.4: Setup has no Reset', async () => {
    await openApp();
    await press(button('Event 38 E400'));
    expect(screen.queryByRole('button', { name: 'Reset' })).toBeNull();
  });
});

describe('build profiles', () => {
  test('AC-5.2 and AC-5.11: a new profile offers six toggles, and its rows follow them', async () => {
    await openApp();
    await press(button('Custom multirotor'));
    expect(screen.getAllByRole('switch').map((s) => s.props.accessibilityLabel).sort()).toEqual([
      'ADS-B out', 'ELRS link', 'Extra payload control', 'Live camera feed', 'RFD link', 'RTK',
    ]);
    await type('Profile name', 'Hex v2');
    expect(screen.getByLabelText('Profile code')).toHaveDisplayValue('HEXV');
    await press(screen.getByRole('switch', { name: 'RFD link' }));
    await press(screen.getByRole('switch', { name: 'RTK' }));
    await press(screen.getByRole('switch', { name: 'RTK' }));
    await press(button('Save profile'));
    expect(screen.queryByLabelText('Profile name')).toBeNull();
    await press(button('Hex v2 (HEXV)'));
    expect(id('HEXV-261222-01')).toBeOnTheScreen();
    expect(tab('Pre-flight 0/22')).toBeOnTheScreen();
    await goTo('Pre-flight');
    expect(rowNames()).toContain('RFD command and control link connected to GCS');
    expect(rowNames()).not.toContain('RTK on and connected');
  });

  test('AC-5.7: a code in use is refused with the reason, and a free one is accepted', async () => {
    await openApp();
    await makeHex();
    await press(button('New profile'));
    await type('Profile name', 'Hex v3');
    await press(button('Save profile'));
    expect(screen.getByText('The code HEXV is already used by Hex v2.')).toBeOnTheScreen();
    await type('Profile code', 'hex3');
    expect(screen.queryByText(/already used/)).toBeNull();
    await type('Profile name', 'Hex v3 long');
    expect(screen.getByLabelText('Profile code')).toHaveDisplayValue('HEX3');
    await press(button('Save profile'));
    expect(button('Hex v3 long (HEX3)')).toBeOnTheScreen();
    expect(button('Hex v2 (HEXV)')).toBeOnTheScreen();
  });

  test('AC-5.13: gear can change later, and a used code cannot', async () => {
    await openApp();
    await makeHex();
    await press(button('Hex v2 (HEXV)'));
    await press(button('Change Hex v2'));
    expect(screen.getByRole('switch', { name: 'RFD link' })).toBeChecked();
    await press(screen.getByRole('switch', { name: 'ELRS link' }));
    await press(button('Save profile'));
    expect(tab('Pre-flight 0/23')).toBeOnTheScreen();
    await saveAll();
    await press(button('Change Hex v2'));
    await type('Profile code', 'HEX9');
    await press(button('Save profile'));
    expect(screen.getByText(/already in a flight ID/)).toBeOnTheScreen();
    await press(button('Cancel'));
    expect(button('Hex v2 (HEXV)')).toBeSelected();
  });

  test('a profile the phone cannot store keeps the form open', async () => {
    const { db } = await openApp();
    await press(button('Custom multirotor'));
    await type('Profile name', 'Hex v2');
    db.exec('ALTER TABLE state RENAME TO broken');
    await press(button('Save profile'));
    expect(screen.getByLabelText('Profile name')).toHaveDisplayValue('Hex v2');
    expect(screen.getByText('The profile is not saved yet. Try again.')).toBeOnTheScreen();
  });

  test('the profiles are in view when the app reopens on a custom build', async () => {
    const { db, close } = await openApp();
    await makeHex();
    await press(button('Hex v2 (HEXV)'));
    await close();
    await openApp(db);
    expect(button('Hex v2 (HEXV)')).toBeSelected();
  });

  test('switching to a profile asks first when something is unsaved', async () => {
    await openApp();
    await makeHex();
    await press(button('Event 38 E400'));
    await goTo('Pre-flight');
    await press(box('Motors: no damage'));
    await goTo('Setup');
    await press(button('Custom multirotor'));
    await press(button('Hex v2 (HEXV)'));
    await press(button('Clear and switch'));
    expect(id('HEXV-261222-01')).toBeOnTheScreen();
  });

  test('looking at the profiles does not change the aircraft, and choosing another aircraft hides them', async () => {
    await openApp();
    await makeHex();
    await press(button('Event 38 E400'));
    expect(screen.queryByText('Build profile')).toBeNull();
    await press(button('Custom multirotor'));
    expect(id('E400-261222-01')).toBeOnTheScreen();
  });
});

test('Setup shows the Log Sheet and how many entries are waiting', async () => {
  await openApp();
  expect(screen.getByText('Log Sheet: not connected')).toBeOnTheScreen();
  expect(screen.getByText('Nothing waiting to sync')).toBeOnTheScreen();
  await press(button('Event 38 E400'));
  await saveAll();
  expect(screen.getByText('1 entry waiting to sync')).toBeOnTheScreen();
  await press(button('New flight'));
  await saveAll();
  expect(screen.getByText('2 entries waiting to sync')).toBeOnTheScreen();
});

test('a stored checklist that cannot be read is reported', async () => {
  const { db, close } = await openApp();
  await press(button('Event 38 E400'));
  await close();
  db.run('UPDATE state SET json = ?', ['{']);
  await openApp(db);
  expect(screen.getByRole('alert')).toHaveTextContent(/could not be read/);
  expect(id('Choose an aircraft')).toBeOnTheScreen();
});
