import { catalog } from './catalog';
import { flightClock, soakEndAt } from './timers';
import type { FlightClock } from './timers';
import type {
  Aircraft,
  CatalogItem,
  Checklist,
  ChecklistTab,
  FlightTimes,
  Entry,
  LogTab,
  LoggedPre,
  PayloadTimes,
  Row,
  SaveResult,
  SaveStamp,
  TabContent,
  Timestamp,
  Warning,
} from './types';
import { visibleItems } from './visibleItems';

const BLANK: TabContent = { checked: {}, notes: {}, generalNote: '', plannedMinutes: null, flyingAgain: false };
const PLANNED_TIME = 'pre.plan.planned_min';
const SOAK = 'payload.soak';
const CALIBRATED = 'payload.calibrated';
const ARMED = 'fly.armed';

const NO_PAYLOAD_TIMES: PayloadTimes = { soakStartAt: null, calibratedAt: null };
const NO_FLIGHT_TIMES: FlightTimes = { takeoffAt: null, landingAt: null };

export function newChecklist(): Checklist {
  return {
    tabs: { payload: BLANK, pre: BLANK, fly: BLANK, post: BLANK },
    baseline: { pre: BLANK, post: BLANK },
    payloadTimes: NO_PAYLOAD_TIMES,
    flightTimes: NO_FLIGHT_TIMES,
    logged: { pre: null, post: null },
  };
}

/** Checks an unchecked row, or clears a checked one. */
export function toggleRow(checklist: Checklist, itemId: string, now: Timestamp): Checklist {
  const { tab, typedIn, lockedUntil } = itemById(itemId);
  const { payloadTimes } = checklist;
  if (typedIn) return checklist;
  if (lockedUntil === 'soak_done' && soakEndAt(payloadTimes.soakStartAt, now) === null) return checklist;
  if (itemId === SOAK) {
    return payloadTimes.soakStartAt === null ? { ...checklist, payloadTimes: { soakStartAt: now, calibratedAt: null } } : checklist;
  }
  if (itemId === ARMED) {
    const armed = checklist.flightTimes.takeoffAt !== null;
    if (!armed && needsNewFlight(checklist)) return checklist;
    return { ...checklist, flightTimes: armed ? NO_FLIGHT_TIMES : { takeoffAt: now, landingAt: null } };
  }
  if (itemId === CALIBRATED) {
    return { ...checklist, payloadTimes: { ...payloadTimes, calibratedAt: payloadTimes.calibratedAt === null ? now : null } };
  }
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

/** A blank checklist for the next flight, keeping Payload. */
export function clearFlight({ tabs, payloadTimes }: Checklist): Checklist {
  const blank = newChecklist();
  return { ...blank, tabs: { ...blank.tabs, payload: tabs.payload }, payloadTimes };
}

/** Records the landing and stops the timer. Again, it undoes that. Does nothing before takeoff. */
export function toggleLanded(checklist: Checklist, now: Timestamp): Checklist {
  const { takeoffAt, landingAt } = checklist.flightTimes;
  if (takeoffAt === null) return checklist;
  return { ...checklist, flightTimes: { takeoffAt, landingAt: landingAt === null ? now : null } };
}

/** True when a takeoff or landing is recorded that no Post-flight entry has. Ask before erasing it. */
export function hasUnloggedFlightTimes({ flightTimes: { takeoffAt, landingAt }, logged: { post } }: Checklist): boolean {
  return (takeoffAt !== null && takeoffAt !== post?.takeoffAt) || (landingAt !== null && landingAt !== post?.landingAt);
}

/** True once a landing is logged: one takeoff per flight, so arming again needs a new flight. */
export function needsNewFlight({ logged }: Checklist): boolean {
  return logged.post !== null && logged.post.landingAt !== null;
}

/** The flight timer against the planned time. Null before takeoff. */
export function flightTimer(checklist: Checklist, now: Timestamp): FlightClock | null {
  return flightClock(checklist.flightTimes, plannedTime(checklist), now);
}

/** The rows this aircraft shows on a tab, with how many are done. */
export function tabRows(
  checklist: Checklist,
  aircraft: Aircraft,
  tab: ChecklistTab,
  now: Timestamp,
): { rows: Row[]; done: number; total: number } {
  const content = checklist.tabs[tab];
  const shown = visibleItems(catalog, aircraft.vehicle, tab, aircraft.profile).filter(
    (item) => !(item.hiddenWhenFlyingAgain && content.flyingAgain),
  );
  const rows = shown.map((item) => ({
    id: item.id,
    group: item.group,
    label: item.label,
    checked: isDone(checklist, item, now),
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
  if (tab === 'fly') return { ...cleared, flightTimes: NO_FLIGHT_TIMES };
  if (tab === 'payload') return { ...cleared, payloadTimes: NO_PAYLOAD_TIMES };
  return isLogTab(tab) ? { ...cleared, baseline: { ...cleared.baseline, [tab]: BLANK } } : cleared;
}

/** True for a row that keeps its tab from being saved: no check and no note. */
export function isUnfinished(row: Row): boolean {
  return !row.checked && row.note === '';
}

/** True when a Save would log something the last entry doesn't have. */
export function hasMoreToSave(checklist: Checklist, tab: LogTab, now: Timestamp): boolean {
  const moreToLog = tab === 'pre' ? hasUnloggedPayload(checklist, now) : hasUnloggedFlightTimes(checklist);
  return moreToLog || !sameContent(checklist.tabs[tab], checklist.baseline[tab]);
}

/** Saves a log tab, or says why it can't be saved. */
export function saveTab(checklist: Checklist, aircraft: Aircraft, tab: LogTab, stamp: SaveStamp): SaveResult {
  const now = stamp.savedAt;
  const { rows } = tabRows(checklist, aircraft, tab, now);
  const incomplete = rows.filter(isUnfinished);
  if (incomplete.length > 0) {
    return { ok: false, reason: 'rows_incomplete', rowIds: incomplete.map((row) => row.id) };
  }
  if (!hasMoreToSave(checklist, tab, now)) return { ok: false, reason: 'nothing_changed' };
  const { generalNote, plannedMinutes } = checklist.tabs[tab];
  const payloadRows = tab === 'pre' ? tabRows(checklist, aircraft, 'payload', now).rows : [];
  const saved: Checklist = {
    ...checklist,
    baseline: { ...checklist.baseline, [tab]: checklist.tabs[tab] },
    logged:
      tab === 'pre'
        ? { ...checklist.logged, pre: payloadProgress(checklist, now) }
        : { ...checklist.logged, post: checklist.flightTimes },
  };
  const { soakStartAt, calibratedAt } = checklist.payloadTimes;
  const entry: Entry = {
    ...stamp,
    phase: tab,
    aircraft: aircraft.vehicle.name,
    buildProfile: aircraft.profile?.name ?? null,
    rows: [...payloadRows, ...rows],
    generalNote,
    plannedMinutes: tab === 'pre' ? plannedMinutes : plannedTime(checklist),
    payloadTimes: tab === 'pre' ? { soakStartAt, soakEndAt: soakEndAt(soakStartAt, now), calibratedAt } : null,
    flightTimes: tab === 'post' ? checklist.flightTimes : null,
  };
  return { ok: true, checklist: saved, entry };
}

export function warnings(checklist: Checklist, aircraft: Aircraft, now: Timestamp): Warning[] {
  const found: Warning[] = [];
  const payload = tabRows(checklist, aircraft, 'payload', now);
  if (payload.done < payload.total) found.push('payload_unfinished');
  if (checklist.logged.pre === null || !canReset(checklist, 'pre')) found.push('pre_flight_not_saved');
  if (hasUnloggedCalibration(checklist)) found.push('calibration_not_logged');
  // A landing can't be recorded without a takeoff, so this covers both.
  if (checklist.flightTimes.landingAt === null) found.push('flight_times_missing');
  if (checklist.logged.post !== null && hasUnloggedFlightTimes(checklist)) found.push('flight_times_not_logged');
  return found;
}

function payloadProgress({ tabs, payloadTimes }: Checklist, now: Timestamp): LoggedPre {
  return {
    plannedMinutes: tabs.pre.plannedMinutes,
    payload: tabs.payload.checked,
    soakEndAt: soakEndAt(payloadTimes.soakStartAt, now),
    calibratedAt: payloadTimes.calibratedAt,
  };
}

/** True when a Payload row was finished after the last Pre-flight Save, so no entry carries it yet. */
function hasUnloggedPayload(checklist: Checklist, now: Timestamp): boolean {
  const { pre } = checklist.logged;
  if (pre === null) return false;
  const current = payloadProgress(checklist, now);
  return (
    hasUnloggedCalibration(checklist) ||
    (current.soakEndAt !== null && current.soakEndAt !== pre.soakEndAt) ||
    Object.keys(current.payload).some((id) => !pre.payload[id])
  );
}

function hasUnloggedCalibration({ logged, payloadTimes: { calibratedAt } }: Checklist): boolean {
  return logged.pre !== null && calibratedAt !== null && calibratedAt !== logged.pre.calibratedAt;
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

/** What Pre-flight says now, or what it said when saved if it has been cleared since. */
export function plannedTime({ tabs, logged }: Checklist): number | null {
  const minutes = tabs.pre.plannedMinutes ?? logged.pre?.plannedMinutes ?? null;
  return isWholeMinutes(minutes) ? minutes : null;
}

/** Rows tied to a time or a typed value are done because of that value, not a stored check. */
function isDone(checklist: Checklist, { id, tab }: CatalogItem, now: Timestamp): boolean {
  switch (id) {
    case PLANNED_TIME:
      return isWholeMinutes(checklist.tabs.pre.plannedMinutes);
    case SOAK:
      return soakEndAt(checklist.payloadTimes.soakStartAt, now) !== null;
    case CALIBRATED:
      return checklist.payloadTimes.calibratedAt !== null;
    case ARMED:
      return checklist.flightTimes.takeoffAt !== null;
    default:
      return checklist.tabs[tab].checked[id] === true;
  }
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
