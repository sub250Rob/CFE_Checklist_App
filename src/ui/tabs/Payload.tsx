import { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { currentAircraft, tapRow } from '../../core/appState';
import { resetTab, tabRows } from '../../core/checklist';
import { soakDoneAt, soakRemaining } from '../../core/timers';
import type { PayloadTimes, Timestamp } from '../../core/types';
import type { TabProps } from '../ChecklistApp';
import { countdown, moment } from '../format';
import { Button } from '../parts/Button';
import { Group } from '../parts/Group';
import { NoAircraft } from '../parts/NoAircraft';
import { Row } from '../parts/Row';

const SOAK = 'payload.soak';
const CALIBRATED = 'payload.calibrated';

export function Payload({ session, view, now, ask }: TabProps) {
  const { checklist } = view.state;
  const times = checklist.payloadTimes;
  const tap = useCallback((id: string) => session.change((s) => tapRow(s, id, session.now())), [session]);

  const aircraft = currentAircraft(view.state);
  if (aircraft === null) return <NoAircraft />;

  const clear = () => session.change((s) => ({ ...s, checklist: resetTab(s.checklist, 'payload') }));
  const reset = () => {
    if (times.soakStartAt === null) return clear();
    ask({
      text: 'Reset erases the soak and the calibration. A new soak takes 10 minutes.',
      yes: 'Erase the soak',
      action: clear,
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Group name="Payload" />
      {tabRows(checklist, aircraft, 'payload', now).rows.map((row) => (
        <Row
          key={row.id}
          id={row.id}
          label={row.label}
          checked={row.checked}
          detail={detail(row.id, times, now)}
          locked={row.id === CALIBRATED && soakRemaining(times.soakStartAt, now) !== 0}
          onTap={tap}
        />
      ))}
      <View style={styles.buttons}>
        <Button label="Reset" onPress={reset} />
      </View>
    </ScrollView>
  );
}

/** The second line of the soak and calibration rows. */
function detail(id: string, { soakStartAt, calibratedAt }: PayloadTimes, now: Timestamp): string | undefined {
  const left = soakRemaining(soakStartAt, now);
  if (id === SOAK) {
    if (soakStartAt === null || left === null) return 'Tap to start';
    return left > 0 ? `${countdown(left)} left` : `Done at ${moment(soakDoneAt(soakStartAt), now)}`;
  }
  if (id === CALIBRATED) {
    if (left !== 0) return 'Locked until the soak is done';
    return calibratedAt === null ? undefined : `Done at ${moment(calibratedAt, now)}`;
  }
  return undefined;
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 8 },
  buttons: { flexDirection: 'row', marginTop: 8 },
});
