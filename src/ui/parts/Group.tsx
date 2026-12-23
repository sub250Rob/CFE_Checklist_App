import { StyleSheet } from 'react-native';

import { Words } from './Words';

/** The header above a group of rows. */
export function Group({ name }: { name: string }) {
  return (
    <Words gold accessibilityRole="header" style={styles.group}>
      {name}
    </Words>
  );
}

const styles = StyleSheet.create({ group: { marginTop: 12, textTransform: 'uppercase', letterSpacing: 2 } });
