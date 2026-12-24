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
  const { sheet } = view;

  return (
    <View style={styles.block}>
      <Words>{sheet ? `Log Sheet: ${sheet.name}` : 'Log Sheet: not connected'}</Words>
      {view.account !== null && <Words>{`Google account: ${view.account}`}</Words>}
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
      <Connecting session={session} view={view} now={now} ask={ask} />
    </View>
  );
}

/** The buttons for the Google account and its Log Sheets. */
function Connecting({ session, view, now, ask }: TabProps) {
  const { account, sheet, choices, busy, attention } = view;
  if (!session.canSignIn) return <Words>Google sign-in is not set up in this copy of the app yet.</Words>;
  if (busy) return <Words gold>Waiting for Google...</Words>;
  if (account === null) return <Button label="Sign in with Google" onPress={() => void session.signIn()} />;

  if (choices !== null) {
    return (
      <>
        <Words gold>{choices.length === 0 ? 'This account has no Log Sheet yet.' : 'Choose a Log Sheet'}</Words>
        {choices.map((file) => (
          <Button
            key={file.sheetId}
            label={`${file.name}, made ${moment(file.createdAt, now)}`}
            selected={file.sheetId === sheet?.sheetId}
            onPress={() => void session.chooseSheet(file)}
          />
        ))}
        <Button label="Make a new Log Sheet" onPress={() => void session.makeSheet()} />
        <Button label="Cancel" onPress={session.stopChoosing} />
      </>
    );
  }

  /** Says first which entries will have to wait for this account to come back. */
  const leave = (yes: string, action: () => void) => {
    const left = view.entries.filter((stored) => stored.syncedAt === null && stored.sheet?.account === account).length;
    if (left === 0) return action();
    ask({ text: `${entryCount(left)} for ${account} not synced yet. They stay on this phone until ${account} signs in again.`, yes, action });
  };
  const signedOutByGoogle = attention.some((item) => item.problem === 'sign_in' && item.sheet.account === account);
  return (
    <>
      {signedOutByGoogle && <Button label="Sign in again" filled onPress={() => void session.signIn()} />}
      <Button label={sheet ? 'Change Log Sheet' : 'Choose a Log Sheet'} onPress={() => void session.listSheets()} />
      <View style={styles.pair}>
        <Button label="Switch account" onPress={() => leave('Switch account', () => void session.signIn())} />
        <Button label="Sign out" onPress={() => leave('Sign out', () => void session.signOut())} />
      </View>
    </>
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
  return `${stuck} ${which} was deleted, or this account can't change it.`;
}

const styles = StyleSheet.create({ block: { marginTop: 8, gap: 8 }, pair: { flexDirection: 'row', gap: 10 } });
