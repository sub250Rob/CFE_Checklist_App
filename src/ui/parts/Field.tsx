import { useContext, useRef } from 'react';
import type { TextInputInstance, TextInputProps } from 'react-native';
import { StyleSheet, TextInput } from 'react-native';

import { CREAM, GOLD, MONO, TAP_HEIGHT } from '../theme';
import { TypingContext } from './Page';

/** A box to type in. The label is read out by screen readers. */
export function Field({ label, style, ...rest }: TextInputProps & { label: string }) {
  const input = useRef<TextInputInstance>(null);
  const typing = useContext(TypingContext);
  return (
    <TextInput
      {...rest}
      ref={input}
      accessibilityLabel={label}
      keyboardAppearance="dark"
      selectionColor={GOLD}
      onFocus={() => typing.start(input.current)}
      onBlur={typing.stop}
      onLayout={typing.moved}
      style={[styles.field, style]}
    />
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
