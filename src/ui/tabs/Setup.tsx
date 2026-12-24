import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { changeProfile, chooseAircraft, createProfile, currentFlightId, newFlight } from '../../core/appState';
import type { AppState, BuildProfile, Vehicle } from '../../core/types';
import { toggleableGear } from '../../core/visibleItems';
import type { TabProps } from '../ChecklistApp';
import { AircraftIcon } from '../drawings/AircraftIcon';
import { Button } from '../parts/Button';
import { Corners } from '../parts/Corners';
import { Notice } from '../parts/Notice';
import { Page } from '../parts/Page';
import { Words } from '../parts/Words';
import { startOver } from '../startOver';
import { GOLD } from '../theme';
import { History } from './History';
import { LogSheet } from './LogSheet';
import { ProfileForm } from './ProfileForm';

export function Setup(props: TabProps & { active: boolean }) {
  const { session, view, now } = props;
  const { state, unreadable } = view;
  const { chosen } = state;
  const [historyOpen, setHistoryOpen] = useState(false);
  const [lookingAtProfiles, setLookingAtProfiles] = useState(false);
  const { custom } = session.vehicles;
  const customChosen = chosen?.vehicle.id === custom.id;

  const choose = (vehicle: Vehicle) => {
    setLookingAtProfiles(vehicle.id === custom.id);
    if (vehicle.id !== custom.id) startOver(props, 'Clear and switch', (s) => chooseAircraft(s, vehicle));
  };

  if (historyOpen) return <History entries={view.entries} now={now} active={props.active} onClose={() => setHistoryOpen(false)} />;

  return (
    <Page>
      {unreadable && <Notice text="The stored checklist could not be read, so the app started blank. Saved entries are not affected." />}
      <Corners>
        <Words gold>Flight</Words>
        <View style={styles.flight}>
          <Words big>{currentFlightId(state, now) ?? 'Choose an aircraft'}</Words>
          {chosen && <AircraftIcon id={chosen.vehicle.id} color={GOLD} />}
        </View>
      </Corners>
      {Object.values(session.vehicles).map((vehicle) => {
        const isChosen = chosen?.vehicle.id === vehicle.id;
        return (
          <Button
            key={vehicle.id}
            label={vehicle.name}
            aircraft={vehicle.id}
            filled={isChosen}
            selected={isChosen}
            onPress={() => choose(vehicle)}
          />
        );
      })}
      {(customChosen || lookingAtProfiles) && (
        <Profiles
          session={session}
          state={state}
          onChoose={({ code }) => startOver(props, 'Clear and switch', (s) => chooseAircraft(s, custom, code))}
        />
      )}
      {chosen && <Button label="New flight" onPress={() => startOver(props, 'Clear and start new flight', newFlight)} />}
      <LogSheet {...props} />
      <Button label="History" onPress={() => setHistoryOpen(true)} />
    </Page>
  );
}

interface ProfilesProps {
  session: TabProps['session'];
  state: AppState;
  onChoose: (profile: BuildProfile) => void;
}

/** The custom multirotor's build profiles: choose one, change one, or make one. */
function Profiles({ session, state, onChoose }: ProfilesProps) {
  const { profiles, chosen } = state;
  // The code of the one being changed, or 'new'. With no profiles yet, the form for a new one is open.
  const [open, setOpen] = useState<string | null>(profiles.length === 0 ? 'new' : null);
  const existing = profiles.find((profile) => profile.code === open);

  const save = (profile: BuildProfile): string | null => {
    const attempt = (s: AppState) =>
      existing ? changeProfile(s, session.vehicles, existing.code, profile) : createProfile(s, session.vehicles, profile);
    const result = attempt(state);
    if (!result.ok) return result.problem;
    if (!session.change(() => result.state)) return 'The profile is not saved yet. Try again.';
    setOpen(null);
    return null;
  };

  return (
    <View style={styles.profiles}>
      <Words gold>Build profile</Words>
      {open !== null ? (
        <ProfileForm
          key={open}
          existing={existing}
          gear={toggleableGear(session.vehicles.custom)}
          onSave={save}
          onCancel={() => setOpen(null)}
        />
      ) : (
        <>
          {profiles.map((profile) => {
            const isChosen = chosen?.profileCode === profile.code;
            return (
              <View key={profile.code} style={styles.profile}>
                <Button
                  label={`${profile.name} (${profile.code})`}
                  filled={isChosen}
                  selected={isChosen}
                  onPress={() => onChoose(profile)}
                />
                <Button label={`Change ${profile.name}`} onPress={() => setOpen(profile.code)} />
              </View>
            );
          })}
          <Button label="New profile" onPress={() => setOpen('new')} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flight: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  profiles: { gap: 10, paddingLeft: 12 },
  profile: { flexDirection: 'row', gap: 10 },
});
