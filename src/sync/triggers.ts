import { addNetworkStateListener } from 'expo-network';
import { AppState } from 'react-native';

/**
 * Syncs now, whenever the pilot returns to the app, and when the network returns.
 * A Save asks for its own sync. Returns a function that stops listening. The only file that uses expo-network.
 */
export function startSyncTriggers(sync: () => Promise<void>): () => void {
  void sync();
  const network = addNetworkStateListener(({ isConnected }) => {
    if (isConnected) void sync();
  });
  const app = AppState.addEventListener('change', (status) => {
    if (status === 'active') void sync();
  });
  return () => {
    network.remove();
    app.remove();
  };
}
