import { Pressable, StyleSheet, View } from 'react-native';

import type { VehicleId } from '../../core/types';
import { AircraftIcon } from '../drawings/AircraftIcon';
import { DIMMED, GOLD, NAVY, TAP_HEIGHT } from '../theme';
import { Words } from './Words';

interface Props {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Filled gold: the chosen one, or the main action. */
  filled?: boolean;
  selected?: boolean;
  /** Draws this aircraft beside the label. */
  aircraft?: VehicleId;
}

export function Button({ label, onPress, disabled = false, filled = false, selected, aircraft }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, filled && styles.filled, (disabled || pressed) && styles.dimmed]}
    >
      {aircraft && (
        <View style={styles.icon}>
          <AircraftIcon id={aircraft} color={filled ? NAVY : GOLD} />
        </View>
      )}
      <Words style={[styles.label, filled && styles.onGold]}>{label}</Words>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexGrow: 1,
    minHeight: TAP_HEIGHT,
    padding: 12,
    borderWidth: 1,
    borderColor: GOLD,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { position: 'absolute', left: 12 },
  filled: { backgroundColor: GOLD },
  dimmed: { opacity: DIMMED },
  label: { textAlign: 'center' },
  onGold: { color: NAVY, fontWeight: 'bold' },
});
