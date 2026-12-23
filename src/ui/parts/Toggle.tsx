import { Pressable, StyleSheet } from 'react-native';

import { TAP_HEIGHT } from '../theme';
import { Mark } from './Row';
import { Words } from './Words';

/** An on/off choice. */
export function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={() => onChange(!on)}
      style={styles.toggle}
    >
      <Mark checked={on} />
      <Words style={styles.label}>{label}</Words>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toggle: { minHeight: TAP_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { flex: 1 },
});
