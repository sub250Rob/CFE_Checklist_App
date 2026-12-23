import { useEffect, useState, useSyncExternalStore } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';

import { currentAircraft } from '../core/appState';
import { tabRows } from '../core/checklist';
import { soakRemaining } from '../core/timers';
import type { AppState, ChecklistTab, Timestamp } from '../core/types';
import { countdown } from './format';
import type { Question } from './parts/ConfirmBox';
import { ConfirmBox } from './parts/ConfirmBox';
import { Notice } from './parts/Notice';
import { Words } from './parts/Words';
import type { Session, View as SessionView } from './session';
import { LogTabScreen } from './tabs/LogTabScreen';
import { Payload } from './tabs/Payload';
import { Setup } from './tabs/Setup';
import { DIMMED, GOLD, NAVY, TAP_HEIGHT } from './theme';

type TabName = 'setup' | ChecklistTab;

const TABS: { name: TabName; label: string }[] = [
  { name: 'setup', label: 'Setup' },
  { name: 'payload', label: 'Payload' },
  { name: 'pre', label: 'Pre-flight' },
  { name: 'fly', label: 'Fly' },
  { name: 'post', label: 'Post-flight' },
];

/** What every tab gets. */
export interface TabProps {
  session: Session;
  view: SessionView;
  now: Timestamp;
  ask: (question: Question) => void;
}

/** The phone's time, updated each second. */
function useNow(read: () => Timestamp): Timestamp {
  const [now, setNow] = useState(read);
  useEffect(() => {
    const second = (at: Timestamp) => Math.floor(at / 1000);
    const tick = setInterval(() => setNow((shown) => (second(read()) === second(shown) ? shown : read())), 250);
    return () => clearInterval(tick);
  }, [read]);
  return now;
}

/** How far a tab is, like 12/24. The Payload tab shows the soak countdown while it runs. */
function badge(state: AppState, name: TabName, now: Timestamp): string {
  const aircraft = currentAircraft(state);
  if (name === 'setup' || aircraft === null) return '';
  const soakLeft = soakRemaining(state.checklist.payloadTimes.soakStartAt, now);
  if (name === 'payload' && soakLeft !== null && soakLeft > 0) return countdown(soakLeft);
  const { done, total } = tabRows(state.checklist, aircraft, name, now);
  return `${done}/${total}`;
}

export function ChecklistApp({ session }: { session: Session }) {
  const view = useSyncExternalStore(session.subscribe, session.view);
  const now = useNow(session.now);
  const [current, setCurrent] = useState<TabName>('setup');
  const [question, setQuestion] = useState<Question | null>(null);

  const props: TabProps = { session, view, now, ask: setQuestion };
  const screens: Record<TabName, React.ReactNode> = {
    setup: <Setup {...props} />,
    payload: <Payload {...props} />,
    pre: <LogTabScreen {...props} tab="pre" />,
    fly: <Words style={styles.empty}>Fly comes in part 2.</Words>,
    post: <Words style={styles.empty}>Post-flight comes in part 2.</Words>,
  };

  return (
    <KeyboardAvoidingView style={styles.app} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      {view.problem !== null && <Notice text={view.problem} />}
      {/* All tabs stay open, so each keeps its place when you come back to it. */}
      {TABS.map(({ name }) => (
        <View key={name} style={name === current ? styles.shown : styles.hidden}>
          {screens[name]}
        </View>
      ))}
      <View style={styles.bar} accessibilityRole="tablist">
        {TABS.map(({ name, label }) => {
          const progress = badge(view.state, name, now);
          return (
            <Pressable
              key={name}
              accessibilityRole="tab"
              accessibilityLabel={`${label} ${progress}`.trim()}
              accessibilityState={{ selected: name === current }}
              onPress={() => setCurrent(name)}
              style={[styles.tab, name === current && styles.tabChosen]}
            >
              <Words gold={name === current} numberOfLines={1} adjustsFontSizeToFit style={styles.tabLabel}>
                {label}
              </Words>
              <Words gold style={styles.progress}>
                {progress}
              </Words>
            </Pressable>
          );
        })}
      </View>
      {question && <ConfirmBox question={question} onClose={() => setQuestion(null)} />}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: NAVY },
  shown: { flex: 1 },
  hidden: { display: 'none' },
  empty: { padding: 20, opacity: DIMMED },
  bar: { flexDirection: 'row', borderTopWidth: 1, borderColor: GOLD },
  tab: { flex: 1, minHeight: TAP_HEIGHT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  tabChosen: { borderTopWidth: 3, borderColor: GOLD },
  tabLabel: { fontSize: 11 },
  progress: { fontSize: 13 },
});
