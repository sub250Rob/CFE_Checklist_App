import { randomUUID } from 'expo-crypto';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import vehiclesFile from './config/vehicles.json';
import { parseVehicles } from './src/core/vehicles';
import { expoNotifier } from './src/notifications/expoNotifier';
import { openExpoDb } from './src/storage/expoDb';
import { openStore } from './src/storage/store';
import { ChecklistApp } from './src/ui/ChecklistApp';
import { Notice } from './src/ui/parts/Notice';
import type { Session } from './src/ui/session';
import { createSession } from './src/ui/session';
import { NAVY } from './src/ui/theme';

/** Connects the phone's storage, clock and alerts to the screens. */
function start(): Session | string {
  try {
    const vehicles = parseVehicles(vehiclesFile);
    const store = openStore(openExpoDb('checklist.db'), vehicles);
    return createSession({ store, vehicles, notifier: expoNotifier, now: Date.now, newId: randomUUID });
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

export default function App() {
  const [started] = useState(start);
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SafeAreaView style={{ flex: 1, backgroundColor: NAVY }}>
        {typeof started === 'string' ? <Notice text={`The app could not start: ${started}`} /> : <ChecklistApp session={started} />}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
