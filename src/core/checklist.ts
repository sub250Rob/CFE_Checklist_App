import { catalog } from './catalog';
import type {
  Aircraft,
  CatalogItem,
  Checklist,
  ChecklistTab,
  LogTab,
  Row,
  SaveResult,
  SaveStamp,
  TabContent,
  Warning,
} from './types';
import { visibleItems } from './visibleItems';

const BLANK: TabContent = { checked: {}, notes: {}, generalNote: '', plannedMinutes: null, flyingAgain: false };

export function newChecklist(): Checklist {
  return {
    tabs: { payload: BLANK, pre: BLANK, fly: BLANK, post: BLANK },
    baseline: { pre: BLANK, post: BLANK },
    loggedPayload: null,
  };
}

/** Checks an unchecked row, or clears a checked one. */
export function toggleRow(checklist: Checklist, itemId: string): Checklist {
  const { tab, typedIn } = itemById(itemId);
  if (typedIn) return checklist;
  const { checked } = checklist.tabs[tab];
  return edit(checklist, tab, {
    checked: checked[itemId] ? without(checked, itemId) : { ...checked, [itemId]: true },
  });
}

export function setNote(checklist: Checklist, itemId: string, note: string): Checklist {
  const { tab } = itemById(itemId);
  const others = without(checklist.tabs[tab].notes, itemId);
  return edit(checklist, tab, { notes: note.trim() === '' ? others : { ...others, [itemId]: note } });
}

export function setGeneralNote(checklist: Checklist, tab: LogTab, note: string): Checklist {
  return edit(checklist, tab, { generalNote: note });
}

export function setPlannedMinutes(checklist: Checklist, minutes: number | null): Checklist {
  return edit(checklist, 'pre', { plannedMinutes: minutes });
}

export function setFlyingAgain(checklist: Checklist, on: boolean): Checklist {
  return edit(checklist, 'post', { flyingAgain: on });
}

/** The rows this aircraft shows on a tab, with how many are done. */
export function tabRows(checklist: Checklist, aircraft: Aircraft, tab: ChecklistTab): { rows: Row[]; done: number; total: number } {
  const content = checklist.tabs[tab];
  const shown = visibleItems(catalog, aircraft.vehicle, tab, aircraft.profile).filter(
    (item) => !(item.hiddenWhenFlyingAgain && content.flyingAgain),
  );
  const rows = shown.map((item) => ({
    id: item.id,
    group: item.group,
    label: item.label,
    checked: item.typedIn ? isWholeMinutes(content.plannedMinutes) : content.checked[item.id] === true,
    note: content.notes[item.id] ?? '',
  }));
  return { rows, done: rows.filter((row) => row.checked).length, total: rows.length };
}

/** Log tabs can only be reset once everything on them is saved. */
export function canReset(checklist: Checklist, tab: ChecklistTab): boolean {
  return !isLogTab(tab) || sameContent(checklist.tabs[tab], checklist.baseline[tab]);
}

/** Clears one tab. Returns the checklist unchanged when Reset isn't allowed. */
export function resetTab(checklist: Checklist, tab: ChecklistTab): Checklist {
  if (!canReset(checklist, tab)) return checklist;
  const cleared = edit(checklist, tab, BLANK);
  return isLogTab(tab) ? { ...cleared, baseline: { ...cleared.baseline, [tab]: BLANK } } : cleared;
}

/** Saves a log tab, or says why it can't be saved. */
export function saveTab(checklist: Checklist, aircraft: Aircraft, tab: LogTab, stamp: SaveStamp): SaveResult {
  const { rows } = tabRows(checklist, aircraft, tab);
  const incomplete = rows.filter((row) => !row.checked && row.note === '');
  if (incomplete.length > 0) {
    return { ok: false, reason: 'rows_incomplete', rowIds: incomplete.map((row) => row.id) };
  }
  const payloadProgress =
    tab === 'pre' && Object.keys(checklist.tabs.payload.checked).some((id) => hasUnloggedPayload(checklist, id));
  if (sameContent(checklist.tabs[tab], checklist.baseline[tab]) && !payloadProgress) {
    return { ok: false, reason: 'nothing_changed' };
  }
  const { generalNote, plannedMinutes } = checklist.tabs[tab];
  const payloadRows = tab === 'pre' ? tabRows(checklist, aircraft, 'payload').rows : [];
  const saved: Checklist = {
    ...checklist,
    baseline: { ...checklist.baseline, [tab]: checklist.tabs[tab] },
    loggedPayload: tab === 'pre' ? checklist.tabs.payload.checked : checklist.loggedPayload,
  };
  return { ok: true, checklist: saved, entry: { ...stamp, phase: tab, rows: [...payloadRows, ...rows], generalNote, plannedMinutes } };
}

export function warnings(checklist: Checklist, aircraft: Aircraft): Warning[] {
  const found: Warning[] = [];
  const payload = tabRows(checklist, aircraft, 'payload');
  if (payload.done < payload.total) found.push('payload_unfinished');
  if (checklist.loggedPayload === null || !canReset(checklist, 'pre')) found.push('pre_flight_not_saved');
  if (hasUnloggedPayload(checklist, 'payload.calibrated')) found.push('calibration_not_logged');
  return found;
}

/** True when a Payload row was checked after the last Pre-flight Save, so no entry carries it yet. */
function hasUnloggedPayload({ tabs, loggedPayload }: Checklist, itemId: string): boolean {
  return loggedPayload !== null && tabs.payload.checked[itemId] === true && !loggedPayload[itemId];
}

function isLogTab(tab: ChecklistTab): tab is LogTab {
  return tab === 'pre' || tab === 'post';
}

function sameContent(a: TabContent, b: TabContent): boolean {
  return (
    sameRecord(a.checked, b.checked) &&
    sameRecord(a.notes, b.notes) &&
    a.generalNote === b.generalNote &&
    a.plannedMinutes === b.plannedMinutes &&
    a.flyingAgain === b.flyingAgain
  );
}

/** Same keys and values, whatever order they were added in. */
function sameRecord<T>(a: Readonly<Record<string, T>>, b: Readonly<Record<string, T>>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

function isWholeMinutes(minutes: number | null): boolean {
  return Number.isInteger(minutes) && Number(minutes) > 0;
}

function itemById(itemId: string): CatalogItem {
  const item = catalog.find((candidate) => candidate.id === itemId);
  if (!item) throw new Error(`No checklist row has the ID "${itemId}"`);
  return item;
}

function edit(checklist: Checklist, tab: ChecklistTab, change: Partial<TabContent>): Checklist {
  return { ...checklist, tabs: { ...checklist.tabs, [tab]: { ...checklist.tabs[tab], ...change } } };
}

function without<T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
}
