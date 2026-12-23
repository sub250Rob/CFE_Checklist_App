import { StyleSheet } from 'react-native';

import { Words } from './Words';

export function NoAircraft() {
  return <Words style={styles.words}>Choose an aircraft on Setup first.</Words>;
}

const styles = StyleSheet.create({ words: { padding: 20 } });
