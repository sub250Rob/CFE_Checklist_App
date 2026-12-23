import { soakDoneAt } from '../core/timers';
import type { Checklist, Timestamp } from '../core/types';

const SOAK_ALERT = 'soak-done';

/** What the soak alert needs from the phone's notifications. */
export interface Notifier {
  /** Asks for permission if it hasn't been decided yet. */
  allowed(): Promise<boolean>;
  schedule(id: string, at: Timestamp, title: string, body: string): Promise<void>;
  cancel(id: string): Promise<void>;
}

/** Call after every change to the checklist. Acts only when the soak was started or cleared. */
export async function updateSoakAlert(notifier: Notifier, before: Checklist, after: Checklist): Promise<void> {
  const { soakStartAt } = after.payloadTimes;
  if (soakStartAt === before.payloadTimes.soakStartAt) return;
  if (soakStartAt === null) return notifier.cancel(SOAK_ALERT);
  if (await notifier.allowed()) {
    await notifier.schedule(SOAK_ALERT, soakDoneAt(soakStartAt), 'Soak done', 'Calibration is unlocked.');
  }
}
