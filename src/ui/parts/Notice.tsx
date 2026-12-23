import { StyleSheet, View } from 'react-native';

import { GOLD } from '../theme';
import { Words } from './Words';

/** A warning or a problem, with a gold bar beside it. */
export function Notice({ text }: { text: string }) {
  return (
    <View accessible accessibilityRole="alert" style={styles.notice}>
      <Words gold>{text}</Words>
    </View>
  );
}

const styles = StyleSheet.create({ notice: { borderLeftWidth: 4, borderColor: GOLD, paddingLeft: 12, paddingVertical: 8 } });
