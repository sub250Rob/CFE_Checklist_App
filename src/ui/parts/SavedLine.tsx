import type { Timestamp } from '../../core/types';
import type { StoredEntry } from '../../storage/store';
import { moment } from '../format';
import { Words } from './Words';

/** When an entry was saved, with a gold mark once it is in the Log Sheet. */
export function SavedLine({ stored: { entry, syncedAt }, now }: { stored: StoredEntry; now: Timestamp }) {
  const saved = `Saved ${moment(entry.savedAt, now)}`;
  return syncedAt === null ? <Words>{`${saved}, waiting to sync`}</Words> : <Words gold>{`${saved}, synced \u2713`}</Words>;
}
