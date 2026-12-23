import { memo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CREAM, DIMMED, GOLD, NAVY, NOTE_WIDTH, TAP_HEIGHT } from '../theme';
import { Field } from './Field';
import { Flash } from './Flash';
import { Words } from './Words';

interface Props {
  id: string;
  label: string;
  checked: boolean;
  /** A second line, such as the time left. */
  detail?: string;
  /** Can't be tapped yet. */
  locked?: boolean;
  note?: string;
  /** Outlined because a Save was refused over it. */
  missing?: boolean;
  /** Set to a new number to flash the row. */
  flash?: number;
  onFlashed?: () => void;
  onTap: (id: string) => void;
  /** Left out for rows that take no note. */
  onNote?: (id: string, note: string) => void;
  /** For the row that is done by typing minutes instead of tapping. */
  minutes?: { value: number | null; onChange: (value: number | null) => void };
}

/** One checklist row with its note. The whole row is the tap target; the note button is apart from it. */
export const Row = memo(function Row({
  id,
  label,
  checked,
  detail,
  locked = false,
  note = '',
  missing = false,
  flash,
  onFlashed,
  onTap,
  onNote,
  minutes,
}: Props) {
  const [noteOpen, setNoteOpen] = useState(false);
  return (
    <View style={missing && styles.missing}>
      <View style={[styles.row, checked && styles.checked]}>
        {minutes ? (
          <View style={styles.tapArea}>
            <Words style={[styles.label, checked && styles.onGold]}>{label}</Words>
            <Field
              label={label}
              value={minutes.value === null ? '' : String(minutes.value)}
              onChangeText={(text) => minutes.onChange(Number(text.replace(/\D/g, '')) || null)}
              keyboardType="number-pad"
              maxLength={3}
              style={styles.minutes}
            />
          </View>
        ) : (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={label}
            accessibilityHint={missing ? 'Needs a check or a note' : undefined}
            accessibilityState={{ checked, disabled: locked }}
            disabled={locked}
            onPress={() => onTap(id)}
            style={[styles.tapArea, locked && styles.locked]}
          >
            <Mark checked={checked} onGold />
            <View style={styles.label}>
              <Words style={checked && styles.onGold}>{label}</Words>
              {detail && <Words style={[styles.detail, checked && styles.onGold]}>{detail}</Words>}
            </View>
          </Pressable>
        )}
        {onNote && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Note for ${label}`}
            onPress={() => setNoteOpen(!noteOpen)}
            style={[styles.noteButton, checked && styles.noteButtonOnGold]}
          >
            <Words style={[styles.noteWord, checked && styles.onGold]}>note</Words>
          </Pressable>
        )}
      </View>
      {onNote && (noteOpen || note !== '') && (
        <Field label={`Note: ${label}`} value={note} onChangeText={(text) => onNote(id, text)} placeholder="Note" placeholderTextColor={GOLD} multiline />
      )}
      {flash !== undefined && onFlashed && <Flash key={flash} id={id} onDone={onFlashed} />}
    </View>
  );
});

/** The box with its tick. `onGold` when what is behind it turns gold. */
export function Mark({ checked, onGold = false }: { checked: boolean; onGold?: boolean }) {
  return (
    <View style={[styles.mark, checked && onGold && styles.markOnGold]}>
      {checked && <Words style={[styles.tick, onGold && styles.onGold]}>{'\u2713'}</Words>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: TAP_HEIGHT, flexDirection: 'row', borderWidth: 1, borderColor: GOLD },
  checked: { backgroundColor: GOLD },
  missing: { borderWidth: 3, borderColor: GOLD },
  tapArea: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 8 },
  mark: { width: 24, height: 24, borderWidth: 2, borderColor: CREAM, alignItems: 'center', justifyContent: 'center' },
  markOnGold: { borderColor: NAVY },
  tick: { color: GOLD, fontWeight: 'bold', lineHeight: 20 },
  label: { flex: 1 },
  locked: { opacity: DIMMED },
  detail: { fontSize: 13, marginTop: 2 },
  onGold: { color: NAVY },
  minutes: { width: 84, textAlign: 'center', backgroundColor: NAVY },
  noteButton: { width: NOTE_WIDTH, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderColor: GOLD },
  noteButtonOnGold: { borderColor: NAVY },
  noteWord: { fontSize: 17 },
});
