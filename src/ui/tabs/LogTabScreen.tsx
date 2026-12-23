import { useCallback, useRef, useState } from 'react';
import type { ScrollViewInstance } from 'react-native';
import { ScrollView, StyleSheet, View } from 'react-native';

import { currentAircraft, currentFlightId, tapRow } from '../../core/appState';
import { canReset, hasMoreToSave, isUnfinished, resetTab, setGeneralNote, setNote, setPlannedMinutes, tabRows, warnings } from '../../core/checklist';
import type { Checklist, LogTab, Warning } from '../../core/types';
import type { StoredEntry } from '../../storage/store';
import type { TabProps } from '../ChecklistApp';
import { timeOfDay } from '../format';
import { Button } from '../parts/Button';
import { Field } from '../parts/Field';
import { Group } from '../parts/Group';
import { NoAircraft } from '../parts/NoAircraft';
import { Notice } from '../parts/Notice';
import { Row } from '../parts/Row';
import { Words } from '../parts/Words';
import { GOLD } from '../theme';

const PLANNED_TIME = 'pre.plan.planned_min';

const WARNINGS: Record<LogTab, Partial<Record<Warning, string>>> = {
  pre: {
    payload_unfinished: 'Payload is not finished.',
    calibration_not_logged: 'The calibration is not in the log yet. Save again to add it.',
  },
  post: {},
};

/** Pre-flight or Post-flight: the tabs that are saved to the log. */
export function LogTabScreen({ session, view, now, tab }: TabProps & { tab: LogTab }) {
  const { state, entries } = view;
  const { checklist } = state;
  const list = useRef<ScrollViewInstance>(null);
  const rowTops = useRef<Record<string, number>>({});
  // A refused Save counts until the next Save or flight. Both replace the baseline.
  const [refusedAt, setRefusedAt] = useState<Checklist['baseline'] | null>(null);

  const edit = useCallback(
    (change: (checklist: Checklist) => Checklist) => session.change((s) => ({ ...s, checklist: change(s.checklist) })),
    [session],
  );
  const tap = useCallback((id: string) => session.change((s) => tapRow(s, id, session.now())), [session]);
  const note = useCallback((id: string, text: string) => edit((c) => setNote(c, id, text)), [edit]);

  const aircraft = currentAircraft(state);
  if (aircraft === null) return <NoAircraft />;

  const { rows } = tabRows(checklist, aircraft, tab, now);
  const missing = refusedAt === checklist.baseline ? rows.filter(isUnfinished) : [];

  const save = () => {
    const outcome = session.save(tab);
    if (outcome.ok || outcome.reason !== 'rows_incomplete') return;
    setRefusedAt(checklist.baseline);
    list.current?.scrollTo({ y: rowTops.current[outcome.rowIds[0]] ?? 0 });
  };

  return (
    <ScrollView ref={list} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      <Words big>{currentFlightId(state, now)}</Words>
      {warnings(checklist, aircraft, now).map((warning) => {
        const text = WARNINGS[tab][warning];
        return text && <Notice key={warning} text={text} />;
      })}
      {rows.map((row, i) => (
        <View key={row.id} style={styles.item} onLayout={(event) => void (rowTops.current[row.id] = event.nativeEvent.layout.y)}>
          {row.group !== rows[i - 1]?.group && <Group name={row.group} />}
          <Row
            id={row.id}
            label={row.label}
            checked={row.checked}
            note={row.note}
            missing={missing.includes(row)}
            onTap={tap}
            onNote={note}
            minutes={
              row.id === PLANNED_TIME
                ? { value: checklist.tabs.pre.plannedMinutes, onChange: (value) => edit((c) => setPlannedMinutes(c, value)) }
                : undefined
            }
          />
        </View>
      ))}
      <Field
        label="General notes"
        value={checklist.tabs[tab].generalNote}
        onChangeText={(text) => edit((c) => setGeneralNote(c, tab, text))}
        placeholder="General notes"
        placeholderTextColor={GOLD}
        multiline
      />
      {missing.length > 0 && <Notice text={missingWords(missing.length)} />}
      <View style={styles.buttons}>
        <Button label="Save" filled disabled={!hasMoreToSave(checklist, tab, now)} onPress={save} />
        <Button label="Reset" disabled={!canReset(checklist, tab)} onPress={() => edit((c) => resetTab(c, tab))} />
      </View>
      {entries
        .filter(({ entry }) => entry.flightId === state.flightId && entry.phase === tab)
        .map((stored) => (
          <Words key={stored.entry.entryId}>{savedWords(stored)}</Words>
        ))}
    </ScrollView>
  );
}

function missingWords(count: number): string {
  return count === 1 ? '1 row needs a check or a note.' : `${count} rows need a check or a note.`;
}

function savedWords({ entry }: StoredEntry): string {
  return `Saved ${timeOfDay(entry.savedAt)}, waiting to sync`;
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 8 },
  item: { gap: 8 },
  buttons: { flexDirection: 'row', gap: 12, marginTop: 8 },
});
