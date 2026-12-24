import { render, screen, within } from '@testing-library/react-native';

import type { VehicleId } from '../../core/types';
import { AircraftIcon } from '../drawings/AircraftIcon';
import { GOLD, NAVY } from '../theme';
import { button, goTo, openApp, press, withFakeTime } from '../testing/harness';

withFakeTime();

const hidden = { includeHiddenElements: true };
const AIRCRAFT: [string, VehicleId][] = [
  ['DJI M300', 'm300'],
  ['Striver Mini', 'striver_mini'],
  ['Event 38 E400', 'e400'],
  ['Custom multirotor', 'custom'],
];

test.each(AIRCRAFT)('the %s button carries its own icon', async (name, id) => {
  await openApp();
  expect(within(button(name)).getByTestId(`icon ${id}`, hidden)).toBeTruthy();
  expect(within(button(name)).getAllByTestId(/^icon /, hidden)).toHaveLength(1);
});

test('no two aircraft are drawn the same', async () => {
  const drawn = new Set<string>();
  for (const [, id] of AIRCRAFT) {
    const { toJSON, unmount } = await render(<AircraftIcon id={id} color={GOLD} />);
    drawn.add(JSON.stringify(toJSON()).replace(`icon ${id}`, ''));
    await unmount();
  }
  expect(drawn.size).toBe(4);
});

test('the icon is navy on the chosen button, which is filled gold, and gold on the others', async () => {
  await openApp();
  await press(button('Event 38 E400'));
  expect(within(button('Event 38 E400')).getByTestId('icon e400', hidden)).toHaveProp('stroke', NAVY);
  expect(within(button('DJI M300')).getByTestId('icon m300', hidden)).toHaveProp('stroke', GOLD);
});

test('the chosen aircraft is also drawn beside the flight ID', async () => {
  await openApp();
  expect(screen.getAllByTestId(/^icon /, hidden)).toHaveLength(4);
  await press(button('Striver Mini'));
  expect(screen.getAllByTestId('icon striver_mini', hidden)).toHaveLength(2);
});

test('the grid is behind every tab, and the flight path is on Fly', async () => {
  await openApp();
  await press(button('Event 38 E400'));
  expect(screen.getAllByTestId('grid', hidden)).toHaveLength(1);
  expect(within(screen.getAllByTestId('page')[0]).queryByTestId('grid', hidden)).toBeNull();
  await goTo('Fly');
  expect(screen.getByTestId('flight path', hidden)).toBeTruthy();
});

test('screen readers are told about none of them', async () => {
  await openApp();
  await press(button('Event 38 E400'));
  await goTo('Fly');
  for (const id of ['grid', 'flight path']) expect(screen.queryByTestId(id, { includeHiddenElements: false })).toBeNull();
  await goTo('Setup');
  expect(screen.queryAllByTestId(/^icon /, { includeHiddenElements: false })).toEqual([]);
  expect(button('Event 38 E400')).toHaveProp('accessibilityLabel', 'Event 38 E400');
});
