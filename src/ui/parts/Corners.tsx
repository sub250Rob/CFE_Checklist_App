import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { GOLD } from '../theme';

/** Gold corner brackets around something. */
export function Corners({ children }: { children: ReactNode }) {
  return (
    <View style={styles.frame}>
      <View style={[styles.corner, styles.topLeft]} />
      <View style={[styles.corner, styles.topRight]} />
      <View style={[styles.corner, styles.bottomLeft]} />
      <View style={[styles.corner, styles.bottomRight]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { padding: 16, gap: 4 },
  corner: { position: 'absolute', width: 18, height: 18, borderColor: GOLD },
  topLeft: { top: 0, left: 0, borderTopWidth: 2, borderLeftWidth: 2 },
  topRight: { top: 0, right: 0, borderTopWidth: 2, borderRightWidth: 2 },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: 2, borderLeftWidth: 2 },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: 2, borderRightWidth: 2 },
});
