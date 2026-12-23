import { useEffect, useState } from 'react';
import { BackHandler, FlatList, StyleSheet, View } from 'react-native';

import { minutesFlown } from '../../core/sheetRows';
import type { Entry, Timestamp } from '../../core/types';
import type { StoredEntry } from '../../storage/store';
import { moment } from '../format';
import { Button } from '../parts/Button';
import { Page } from '../parts/Page';
import { SavedLine } from '../parts/SavedLine';
import { Words } from '../parts/Words';
import type { PastFlight } from '../pastFlights';
import { pastFlights } from '../pastFlights';
import { PHASES } from './LogSheet';

interface Props {
  entries: StoredEntry[];
  now: Timestamp;
  /** False while another tab is in front. */
  active: boolean;
  onClose: () => void;
}

/** Every flight on the phone, to read only. */
export function History({ entries, now, active, onClose }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const flights = pastFlights(entries);
  const open = flights.find((flight) => flight.flightId === openId);
  const back = open ? () => setOpenId(null) : onClose;

  // Android's own back button.
  useEffect(() => {
    if (!active) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => listener.remove();
  });

  return (
    <View style={styles.history}>
      <View style={styles.top}>
        <Button label="Back" onPress={back} />
      </View>
      {open ? (
        <Flight key={open.flightId} flight={open} now={now} />
      ) : (
        <FlatList
          data={flights}
          keyExtractor={(flight) => flight.flightId}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Words>No saved flights yet.</Words>}
          renderItem={({ item }) => <Button label={summary(item, now)} onPress={() => setOpenId(item.flightId)} />}
        />
      )}
    </View>
  );
}

function summary({ flightId, entries }: PastFlight, now: Timestamp): string {
  const { entry } = entries[entries.length - 1];
  const synced = entries.every((stored) => stored.syncedAt !== null);
  return [flightId, aircraftName(entry), moment(entry.savedAt, now), synced ? 'synced \u2713' : 'waiting to sync'].join(', ');
}

function aircraftName({ aircraft, buildProfile }: Entry): string {
  return buildProfile === null ? aircraft : `${aircraft}, ${buildProfile}`;
}

function Flight({ flight: { flightId, entries }, now }: { flight: PastFlight; now: Timestamp }) {
  return (
    <Page>
      <Words big>{flightId}</Words>
      <Words>{aircraftName(entries[0].entry)}</Words>
      {entries.map((stored, i) => {
        const { entry } = stored;
        const replaced = entries.slice(i + 1).some((later) => later.entry.phase === entry.phase);
        return (
          <View key={entry.entryId} style={styles.entry}>
            <Words gold accessibilityRole="header">
              {replaced ? `${PHASES[entry.phase]}, replaced by a later Save` : PHASES[entry.phase]}
            </Words>
            <SavedLine stored={stored} now={now} />
            {facts(entry, now).map((fact) => (
              <Words key={fact}>{fact}</Words>
            ))}
            {entry.rows.map((row) => (
              <View key={row.id}>
                <Words gold={!row.checked}>{row.checked ? `\u2713 ${row.label}` : `Not checked: ${row.label}`}</Words>
                {row.note !== '' && <Words style={styles.note}>{`Note: ${row.note}`}</Words>}
              </View>
            ))}
          </View>
        );
      })}
    </Page>
  );
}

/** What an entry holds besides its rows. */
function facts({ plannedMinutes, payloadTimes, flightTimes, generalNote }: Entry, now: Timestamp): string[] {
  const at = (time: Timestamp | null, none: string) => (time === null ? none : moment(time, now));
  const lines: string[] = [];
  if (plannedMinutes !== null) lines.push(`Planned: ${plannedMinutes} min`);
  if (payloadTimes) {
    lines.push(`Soak done: ${at(payloadTimes.soakEndAt, 'no')}`, `Calibrated: ${at(payloadTimes.calibratedAt, 'no')}`);
  }
  if (flightTimes) {
    lines.push(`Takeoff: ${at(flightTimes.takeoffAt, 'not recorded')}`, `Landing: ${at(flightTimes.landingAt, 'not recorded')}`);
  }
  const flown = minutesFlown(flightTimes);
  if (flown !== null) lines.push(`Flight time: ${flown} min`);
  if (generalNote !== '') lines.push(`General notes: ${generalNote}`);
  return lines;
}

const styles = StyleSheet.create({
  history: { flex: 1 },
  top: { flexDirection: 'row', padding: 16, paddingBottom: 0 },
  list: { padding: 16, gap: 10 },
  entry: { gap: 6, marginTop: 16 },
  note: { paddingLeft: 24 },
});
