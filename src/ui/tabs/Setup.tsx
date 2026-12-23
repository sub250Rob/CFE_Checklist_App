import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { changeProfile, chooseAircraft, createProfile, currentFlightId, mustAskFirst, newFlight } from '../../core/appState';
import type { AppState, BuildProfile, Vehicle } from '../../core/types';
import { toggleableGear } from '../../core/visibleItems';
import type { TabProps } from '../ChecklistApp';
import { Button } from '../parts/Button';
import { Corners } from '../parts/Corners';
import { Notice } from '../parts/Notice';
import { Words } from '../parts/Words';
import { ProfileForm } from './ProfileForm';

const UNSAVED = "This flight has checks, notes or times in it that aren't in the log. What isn't saved will be cleared. Payload stays.";

export function Setup({ session, view, now, ask }: TabProps) {
  const { state, entries, unreadable } = view;
  const { chosen } = state;
  const [lookingAtProfiles, setLookingAtProfiles] = useState(false);
  const { custom } = session.vehicles;
  const customChosen = chosen?.vehicle.id === custom.id;
  const waiting = entries.filter((stored) => stored.syncedAt === null).length;

  /** Asks first if the change would lose something, unless it changes nothing. */
  const startOver = (yes: string, change: (state: AppState) => AppState) => {
    if (change(state) === state) return;
    if (mustAskFirst(state)) ask({ text: UNSAVED, yes, action: () => session.change(change) });
    else session.change(change);
  };
  const choose = (vehicle: Vehicle) => {
    setLookingAtProfiles(vehicle.id === custom.id);
    if (vehicle.id !== custom.id) startOver('Clear and switch', (s) => chooseAircraft(s, vehicle));
  };

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      {unreadable && <Notice text="The stored checklist could not be read, so the app started blank. Saved entries are not affected." />}
      <Corners>
        <Words gold>Flight</Words>
        <Words big>{currentFlightId(state, now) ?? 'Choose an aircraft'}</Words>
      </Corners>
      {Object.values(session.vehicles).map((vehicle) => {
        const isChosen = chosen?.vehicle.id === vehicle.id;
        return <Button key={vehicle.id} label={vehicle.name} filled={isChosen} selected={isChosen} onPress={() => choose(vehicle)} />;
      })}
      {(customChosen || lookingAtProfiles) && (
        <Profiles
          session={session}
          state={state}
          onChoose={({ code }) => startOver('Clear and switch', (s) => chooseAircraft(s, custom, code))}
        />
      )}
      {chosen && <Button label="New flight" onPress={() => startOver('Clear and start new flight', newFlight)} />}
      <View style={styles.sync}>
        <Words>Log Sheet: not connected</Words>
        <Words>{waitingWords(waiting)}</Words>
      </View>
    </ScrollView>
  );
}

function waitingWords(count: number): string {
  if (count === 0) return 'Nothing waiting to sync';
  return count === 1 ? '1 entry waiting to sync' : `${count} entries waiting to sync`;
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
  page: { padding: 20, gap: 12 },
  profiles: { gap: 10, paddingLeft: 12 },
  profile: { flexDirection: 'row', gap: 10 },
  sync: { marginTop: 8, gap: 4 },
});
