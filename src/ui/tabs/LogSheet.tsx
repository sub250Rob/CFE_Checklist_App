import { StyleSheet, View } from 'react-native';

import type { StoredEntry } from '../../storage/store';
import type { Attention } from '../../sync/syncer';
import type { TabProps } from '../ChecklistApp';
import { moment } from '../format';
import { Button } from '../parts/Button';
import { Notice } from '../parts/Notice';
import { Words } from '../parts/Words';

/** The part of Setup about the Log Sheet: which one, what is waiting, and what is stuck. */
export function LogSheet({ session, view, now, ask }: TabProps) {
  const waiting = view.entries.filter((stored) => stored.syncedAt === null);
  const { sheet } = session;

  return (
    <View style={styles.block}>
      <Words>{sheet ? `Log Sheet: ${sheet.account}` : 'Log Sheet: not connected'}</Words>
      <Words>{waitingWords(waiting.length)}</Words>
      {view.attention.map((attention) => {
        const from = attention.sheet;
        const stuck = waiting.filter((stored) => stored.sheet?.account === from.account && stored.sheet.sheetId === from.sheetId);
        const canMove = sheet !== null && (sheet.account !== from.account || sheet.sheetId !== from.sheetId);
        return (
          <View key={`${from.account} ${from.sheetId}`} style={styles.block}>
            <Notice text={stuckWords(stuck.length, attention)} />
            {stuck.map(({ entry }: StoredEntry) => (
              <Words key={entry.entryId}>{`${entry.flightId} ${PHASES[entry.phase]}, ${moment(entry.savedAt, now)}`}</Words>
            ))}
            {canMove && (
              <Button
                label="Send them to the current Log Sheet"
                onPress={() =>
                  ask({
                    text: `They will go to the Log Sheet of ${sheet.account} instead of the one they were saved for.`,
                    yes: `Send ${entryCount(stuck.length)}`,
                    action: () => session.sendToCurrent(from),
                  })
                }
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

export const PHASES = { pre: 'Pre-flight', post: 'Post-flight' };

function entryCount(count: number): string {
  return count === 1 ? '1 entry' : `${count} entries`;
}

function waitingWords(count: number): string {
  return count === 0 ? 'Nothing waiting to sync' : `${entryCount(count)} waiting to sync`;
}

function stuckWords(count: number, { sheet, problem, missing }: Attention): string {
  const stuck = `${entryCount(count)} ${count === 1 ? 'is' : 'are'} stuck.`;
  if (problem === 'sign_in') return `${stuck} ${sheet.account} has to sign in again.`;
  const which = `${count === 1 ? 'Its' : 'Their'} Log Sheet (${sheet.account})`;
  if (problem === 'headers_missing') return `${stuck} ${which} lacks: ${missing.join(', ')}.`;
  return `${stuck} ${which} was deleted, or this account can't open it.`;
}

const styles = StyleSheet.create({ block: { marginTop: 8, gap: 8 } });
