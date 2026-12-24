import { StyleSheet, View } from 'react-native';

import { currentAircraft, currentFlightId, newFlight, tapRow } from '../../core/appState';
import {
  flightTimer,
  hasUnloggedFlightTimes,
  needsNewFlight,
  plannedTime,
  resetTab,
  tabRows,
  toggleLanded,
  warnings,
} from '../../core/checklist';
import type { TabProps } from '../ChecklistApp';
import { FlightPath } from '../drawings/FlightPath';
import { moment, stopwatch } from '../format';
import { Button } from '../parts/Button';
import { Corners } from '../parts/Corners';
import { NoAircraft } from '../parts/NoAircraft';
import { Notice } from '../parts/Notice';
import { Page } from '../parts/Page';
import { Row } from '../parts/Row';
import { Words } from '../parts/Words';
import { startOver } from '../startOver';

const MINUTE = 60_000;

export function Fly(props: TabProps) {
  const { session, view, now, ask } = props;
  const { state } = view;
  const { checklist } = state;
  const aircraft = currentAircraft(state);
  if (aircraft === null) return <NoAircraft />;

  const { takeoffAt, landingAt } = checklist.flightTimes;
  const timer = flightTimer(checklist, now);
  const overrun = timer?.overrun === true;

  /** Asks before a change that erases times the log doesn't have. */
  const erase = (action: () => void) => {
    if (!hasUnloggedFlightTimes(checklist)) return action();
    ask({ text: 'This erases the takeoff and landing times, and they are not in the log.', yes: 'Erase the times', action });
  };
  const tapArmed = (id: string) => {
    const tap = () => void session.change((s) => tapRow(s, id, session.now()));
    if (takeoffAt === null) tap();
    else erase(tap);
  };

  return (
    <Page>
      <Words big>{currentFlightId(state, now)}</Words>
      {warnings(checklist, aircraft, now).includes('pre_flight_not_saved') && <Notice text="Pre-flight is not saved yet." />}
      <FlightPath />
      <Corners>
        <Words gold={overrun} style={styles.timer}>
          {stopwatch(timer?.elapsedMs ?? 0)}
        </Words>
        <Words gold={overrun} style={styles.center}>
          {plannedWords(plannedTime(checklist), overrun)}
        </Words>
      </Corners>
      {takeoffAt !== null && <Words>{`Takeoff ${moment(takeoffAt, now)}`}</Words>}
      {landingAt !== null && <Words>{`Landed ${moment(landingAt, now)}`}</Words>}
      {needsNewFlight(checklist) ? (
        <Button label="New flight" filled onPress={() => startOver(props, 'Clear and start new flight', newFlight)} />
      ) : (
        <>
          {tabRows(checklist, aircraft, 'fly', now).rows.map((row) => (
            <Row key={row.id} id={row.id} label={row.label} checked={row.checked} onTap={tapArmed} />
          ))}
          <Button
            label={landingAt === null ? 'Landed' : 'Undo landed'}
            disabled={takeoffAt === null}
            onPress={() => session.change((s) => ({ ...s, checklist: toggleLanded(s.checklist, session.now()) }))}
          />
        </>
      )}
      <View style={styles.buttons}>
        <Button
          label="Reset"
          onPress={() => erase(() => void session.change((s) => ({ ...s, checklist: resetTab(s.checklist, 'fly') })))}
        />
      </View>
    </Page>
  );
}

function plannedWords(minutes: number | null, overrun: boolean): string {
  if (minutes === null) return 'no planned time';
  return overrun ? `past the planned ${stopwatch(minutes * MINUTE)}` : `of ${stopwatch(minutes * MINUTE)} planned`;
}

const styles = StyleSheet.create({
  timer: { fontSize: 64, textAlign: 'center' },
  center: { textAlign: 'center' },
  buttons: { flexDirection: 'row', marginTop: 24 },
});
