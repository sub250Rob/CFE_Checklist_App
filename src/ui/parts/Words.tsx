import type { TextProps } from 'react-native';
import { StyleSheet, Text } from 'react-native';

import { CREAM, GOLD, MONO } from '../theme';

/** Text in the app's font. */
export function Words({ gold, big, style, ...rest }: TextProps & { gold?: boolean; big?: boolean }) {
  return <Text {...rest} style={[styles.words, gold && styles.gold, big && styles.big, style]} />;
}

const styles = StyleSheet.create({
  words: { fontFamily: MONO, color: CREAM, fontSize: 16 },
  gold: { color: GOLD },
  big: { fontSize: 22 },
});
