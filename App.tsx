// Temporary: a page for checking storage, timers and the soak alert on a phone.
// Build step 7 replaces it with the real screens.
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import vehiclesFile from './config/vehicles.json';
import { chooseAircraft, currentAircraft, currentFlightId, newFlight, save, tapRow } from './src/core/appState';
import { flightTimer, setPlannedMinutes, tabRows, toggleLanded } from './src/core/checklist';
import { soakRemaining } from './src/core/timers';
import type { AppState } from './src/core/types';
import { parseVehicles } from './src/core/vehicles';
import { expoNotifier } from './src/notifications/expoNotifier';
import { updateSoakAlert } from './src/notifications/soakAlert';
import { openExpoDb } from './src/storage/expoDb';
import { openStore } from './src/storage/store';

const vehicles = parseVehicles(vehiclesFile);
const store = openStore(openExpoDb('checklist-check.db'), vehicles);
const loaded = store.load();

const clock = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export default function App() {
  const [state, setState] = useState(loaded.state);
  const [saved, setSaved] = useState(() => store.entries().length);
  const [now, setNow] = useState(() => Date.now());
  const [message, setMessage] = useState(loaded.unreadable ? 'Stored state could not be read' : '');

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, []);

  /** Shows a problem on the page instead of hiding it. */
  const report = (error: unknown) => setMessage(error instanceof Error ? error.message : String(error));

  const change = (next: AppState) => {
    try {
      store.saveState(next);
      updateSoakAlert(expoNotifier, state.checklist, next.checklist).catch(report);
      setState(next);
      setMessage('');
    } catch (error) {
      report(error);
    }
  };

  const aircraft = currentAircraft(state);
  const pre = aircraft && tabRows(state.checklist, aircraft, 'pre', now);
  const nextRow = pre?.rows.find((row) => !row.checked && row.id !== 'pre.plan.planned_min');
  const soak = soakRemaining(state.checklist.payloadTimes.soakStartAt, now);
  const flight = flightTimer(state.checklist, now);

  const checkAllAndSave = () => {
    if (!pre) return;
    const checked = pre.rows.reduce((s, row) => (row.checked ? s : tapRow(s, row.id, Date.now())), state);
    const planned = { ...checked, checklist: setPlannedMinutes(checked.checklist, 25) };
    const result = save(planned, 'pre', `check-${Date.now()}`, Date.now());
    if (!result.ok) return setMessage(`Not saved: ${result.reason}`);
    try {
      store.saveEntry(result.state, result.entry, null);
      setState(result.state);
      setSaved(store.entries().length);
      setMessage(`Saved ${result.entry.flightId}`);
    } catch (error) {
      report(error);
    }
  };

  return (
    <View style={styles.page}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Phone check</Text>
        <Text style={styles.line}>Aircraft: {aircraft?.vehicle.name ?? 'none'}</Text>
        <Text style={styles.line}>Flight ID: {currentFlightId(state, now) ?? 'none'}</Text>
        <Text style={styles.line}>Pre-flight: {pre ? `${pre.done}/${pre.total}` : 'none'}</Text>
        <Text style={styles.line}>Soak left: {soak === null ? 'not started' : clock(soak)}</Text>
        <Text style={styles.line}>Flight timer: {flight ? clock(flight.elapsedMs) : 'not armed'}</Text>
        <Text style={styles.line}>Entries on this phone: {saved}</Text>
        <Text style={styles.message}>{message}</Text>

        <Button label="Choose E400" onPress={() => change(chooseAircraft(state, vehicles.e400))} />
        <Button label="Choose M300" onPress={() => change(chooseAircraft(state, vehicles.m300))} />
        {aircraft && (
          <>
            <Button label="Start soak" onPress={() => change(tapRow(state, 'payload.soak', Date.now()))} />
            {nextRow && (
              <Button label={`Check: ${nextRow.label}`} onPress={() => change(tapRow(state, nextRow.id, Date.now()))} />
            )}
            <Button label="Check all and save Pre-flight" onPress={checkAllAndSave} />
            <Button label="Armed" onPress={() => change(tapRow(state, 'fly.armed', Date.now()))} />
            <Button
              label="Landed"
              onPress={() => change({ ...state, checklist: toggleLanded(state.checklist, Date.now()) })}
            />
            <Button label="New flight" onPress={() => change(newFlight(state))} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" style={styles.button} onPress={onPress}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const NAVY = '#0B1F3A';
const CREAM = '#F5EDD8';
const GOLD = '#C9A24B';

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: NAVY },
  content: { paddingTop: 80, paddingHorizontal: 24, paddingBottom: 48, gap: 10 },
  title: { color: GOLD, fontSize: 24, marginBottom: 8 },
  line: { color: CREAM, fontSize: 18 },
  message: { color: GOLD, fontSize: 16, minHeight: 22 },
  button: { borderColor: GOLD, borderWidth: 1, padding: 16 },
  buttonText: { color: CREAM, fontSize: 18 },
});
