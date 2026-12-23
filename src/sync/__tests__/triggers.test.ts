import type { NetworkState } from 'expo-network';
import { addNetworkStateListener } from 'expo-network';
import type { AppStateStatus } from 'react-native';
import { AppState } from 'react-native';

import { startSyncTriggers } from '../triggers';

jest.mock('expo-network', () => ({ addNetworkStateListener: jest.fn() }));

const sync = jest.fn(async () => {});
const removeNetwork = jest.fn();
const removeApp = jest.fn();
let network: (state: NetworkState) => void = () => {};
let app: (status: AppStateStatus) => void = () => {};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(addNetworkStateListener).mockImplementation((listener) => {
    network = listener;
    return { remove: removeNetwork };
  });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    app = listener as typeof app;
    return { remove: removeApp } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
});

test('AC-10.2: syncs when the network returns, not when it goes', () => {
  startSyncTriggers(sync);
  sync.mockClear();
  network({ isConnected: false });
  expect(sync).not.toHaveBeenCalled();
  network({ isConnected: true });
  expect(sync).toHaveBeenCalledTimes(1);
});

test('syncs on opening the app and on returning to it, not on leaving it', () => {
  startSyncTriggers(sync);
  expect(sync).toHaveBeenCalledTimes(1);
  app('background');
  expect(sync).toHaveBeenCalledTimes(1);
  app('active');
  expect(sync).toHaveBeenCalledTimes(2);
});

test('stops listening when told to', () => {
  startSyncTriggers(sync)();
  expect(removeNetwork).toHaveBeenCalled();
  expect(removeApp).toHaveBeenCalled();
});
