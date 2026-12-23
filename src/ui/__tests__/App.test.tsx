import { render, screen } from '@testing-library/react-native';

import { addNetworkStateListener } from 'expo-network';

import App from '../../../App';
import { openNodeDb } from '../../storage/testing/nodeDb';
import { button, goTo, press, withFakeTime } from '../testing/harness';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('../../notifications/expoNotifier', () => ({ expoNotifier: { allowed: async () => false } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'a-uuid' }));
jest.mock('expo-network', () => ({ addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })) }));
const mockOpen = jest.fn();
jest.mock('../../storage/expoDb', () => ({ openExpoDb: (name: string) => mockOpen(name) }));

withFakeTime();

test('the real app opens on Setup with the aircraft from config/vehicles.json', async () => {
  mockOpen.mockImplementation(() => openNodeDb(':memory:'));
  await render(<App />);
  await press(button('Event 38 E400'));
  expect(screen.getByText('E400-261222-01')).toBeOnTheScreen();
  await goTo('Payload');
  expect(screen.getAllByRole('checkbox')).toHaveLength(4);
  expect(addNetworkStateListener).toHaveBeenCalledTimes(1);
});

test('AC-9.2: a failed start says what is wrong instead of showing an empty app', async () => {
  mockOpen.mockImplementation(() => {
    throw new Error('disk is full');
  });
  await render(<App />);
  expect(screen.getByRole('alert')).toHaveTextContent(/could not start.*disk is full/);
});
