import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { suggestCode } from '../../core/profiles';
import type { BuildProfile, GearKey } from '../../core/types';
import { Button } from '../parts/Button';
import { Field } from '../parts/Field';
import { Notice } from '../parts/Notice';
import { Toggle } from '../parts/Toggle';
import { Words } from '../parts/Words';
import { GOLD } from '../theme';

const GEAR_NAMES: Partial<Record<GearKey, string>> = {
  rfd: 'RFD link',
  elrs: 'ELRS link',
  adsbOut: 'ADS-B out',
  rtk: 'RTK',
  payloadControl: 'Extra payload control',
  liveCamera: 'Live camera feed',
};

interface Props {
  /** The profile being changed. Left out for a new one. */
  existing?: BuildProfile;
  gear: GearKey[];
  /** Returns why it can't be saved, or null when it was. */
  onSave: (profile: BuildProfile) => string | null;
  onCancel: () => void;
}

/** Makes or changes a build profile. */
export function ProfileForm({ existing, gear, onSave, onCancel }: Props) {
  const [name, setName] = useState(existing?.name ?? '');
  // Null until typed: the code then follows the name.
  const [typedCode, setTypedCode] = useState<string | null>(existing?.code ?? null);
  const [fitted, setFitted] = useState(existing?.gear ?? {});
  const [problem, setProblem] = useState<string | null>(null);
  const code = typedCode ?? suggestCode(name);

  return (
    <View style={styles.form}>
      <Words gold>Profile name</Words>
      <Field label="Profile name" value={name} onChangeText={setName} placeholder="Hex v2" placeholderTextColor={GOLD} />
      <Words gold>Code for flight IDs, 4 letters or digits</Words>
      <Field
        label="Profile code"
        value={code}
        onChangeText={(text) => {
          setTypedCode(text.toUpperCase());
          setProblem(null);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={4}
      />
      {gear.map((key) => (
        <Toggle
          key={key}
          label={GEAR_NAMES[key] ?? key}
          on={fitted[key] === true}
          onChange={(on) => setFitted({ ...fitted, [key]: on })}
        />
      ))}
      {problem !== null && <Notice text={problem} />}
      <View style={styles.buttons}>
        <Button label="Save profile" filled onPress={() => setProblem(onSave({ name: name.trim(), code, gear: fitted }))} />
        <Button label="Cancel" onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 8, borderWidth: 1, borderColor: GOLD, padding: 12 },
  buttons: { flexDirection: 'row', gap: 12 },
});
