import { Modal, StyleSheet, View } from 'react-native';

import { GOLD, NAVY } from '../theme';
import { Button } from './Button';
import { Words } from './Words';

export interface Question {
  text: string;
  /** What the button that goes ahead says. */
  yes: string;
  action: () => void;
}

/** "Are you sure?" in the app's own colours. */
export function ConfirmBox({ question, onClose }: { question: Question; onClose: () => void }) {
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.page}>
        <View style={styles.shade} />
        <View style={styles.box}>
          <Words>{question.text}</Words>
          <Button
            label={question.yes}
            onPress={() => {
              onClose();
              question.action();
            }}
          />
          <Button label="Cancel" filled onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', padding: 24 },
  shade: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: NAVY, opacity: 0.8 },
  box: { backgroundColor: NAVY, borderWidth: 2, borderColor: GOLD, padding: 20, gap: 12 },
});
