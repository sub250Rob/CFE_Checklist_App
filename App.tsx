import { randomUUID } from 'expo-crypto';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import googleFile from './config/google.json';
import vehiclesFile from './config/vehicles.json';
import { parseVehicles } from './src/core/vehicles';
import { expoNotifier } from './src/notifications/expoNotifier';
import { openExpoDb } from './src/storage/expoDb';
import { openStore } from './src/storage/store';
import { googleAccount } from './src/sync/googleAccount';
import { googleSheets } from './src/sync/googleSheets';
import { startSyncTriggers } from './src/sync/triggers';
import { ChecklistApp } from './src/ui/ChecklistApp';
import { Notice } from './src/ui/parts/Notice';
import type { Session } from './src/ui/session';
import { createSession } from './src/ui/session';
import { NAVY } from './src/ui/theme';

function setTimer(run: () => void, ms: number): () => void {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
}

/** Connects the phone's storage, clock and alerts, and Google, to the screens. */
function start(): Session | string {
  try {
    const vehicles = parseVehicles(vehiclesFile);
    const store = openStore(openExpoDb('checklist.db'), vehicles);
    const google = googleAccount(googleFile.iosClientId);
    const client = googleSheets({ fetch, getPass: google.getPass, setTimer });
    return createSession({ store, vehicles, notifier: expoNotifier, now: Date.now, newId: randomUUID, client, google, setTimer });
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

export default function App() {
  const [started] = useState(start);
  useEffect(() => (typeof started === 'string' ? undefined : startSyncTriggers(started.sync)), [started]);
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SafeAreaView style={{ flex: 1, backgroundColor: NAVY }}>
        {typeof started === 'string' ? <Notice text={`The app could not start: ${started}`} /> : <ChecklistApp session={started} />}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
