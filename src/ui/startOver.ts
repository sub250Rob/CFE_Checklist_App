import { mustAskFirst } from '../core/appState';
import type { AppState } from '../core/types';
import type { TabProps } from './ChecklistApp';

const UNSAVED = "This flight has checks, notes or times in it that aren't in the log. What isn't saved will be cleared. Payload stays.";

/** Makes a change that clears this flight. Asks first if something would be lost, and does nothing if nothing would change. */
export function startOver({ session, view, ask }: TabProps, yes: string, change: (state: AppState) => AppState): void {
  if (change(view.state) === view.state) return;
  if (mustAskFirst(view.state)) ask({ text: UNSAVED, yes, action: () => session.change(change) });
  else session.change(change);
}
