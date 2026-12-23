import type { TextInputProps } from 'react-native';
import { StyleSheet, TextInput } from 'react-native';

import { CREAM, GOLD, MONO, TAP_HEIGHT } from '../theme';

/** A box to type in. The label is read out by screen readers. */
export function Field({ label, style, ...rest }: TextInputProps & { label: string }) {
  return (
    <TextInput {...rest} accessibilityLabel={label} keyboardAppearance="dark" selectionColor={GOLD} style={[styles.field, style]} />
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: TAP_HEIGHT,
    padding: 12,
    borderWidth: 1,
    borderColor: GOLD,
    color: CREAM,
    fontFamily: MONO,
    fontSize: 16,
  },
});
