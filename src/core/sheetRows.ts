import type { Entry, FlightTimes, Row, Timestamp } from './types';

const MINUTE = 60_000;

export type Cell = string | number | null;

/** The columns of the Inspections tab, in the order a new Log Sheet has them. */
export const INSPECTION_COLUMNS = [
  'entry_id', 'flight_id', 'saved_at', 'aircraft', 'build_profile', 'phase', 'checked', 'total', 'unchecked_items', 'general_notes',
  'lens_clean', 'sd_installed', 'soak_start_at', 'soak_end_at', 'calibrated_at', 'planned_min', 'actual_min', 'takeoff_at', 'landing_at',
] as const;
export const ITEM_COLUMNS = ['entry_id', 'flight_id', 'item_id', 'group', 'label', 'status', 'note'] as const;

/** One row of a Log Sheet tab, by column name. */
export type SheetRow = Record<string, Cell>;
type InspectionRow = Record<(typeof INSPECTION_COLUMNS)[number], Cell>;
type ItemRow = Record<(typeof ITEM_COLUMNS)[number], Cell>;

/** An entry as the Log Sheet holds it. */
export function sheetRows(entry: Entry): { inspection: InspectionRow; items: ItemRow[] } {
  const own = entry.rows.filter((row) => !isPayload(row));
  const unchecked = own.filter((row) => !row.checked);
  const payloadCheck = (id: string): Cell => {
    const row = entry.rows.find((r) => r.id === id);
    return row ? yesNo(row.checked) : null;
  };
  return {
    inspection: {
      entry_id: entry.entryId,
      flight_id: entry.flightId,
      saved_at: localTime(entry.savedAt),
      aircraft: entry.aircraft,
      build_profile: entry.buildProfile,
      phase: entry.phase,
      checked: own.length - unchecked.length,
      total: own.length,
      unchecked_items: unchecked.map((row) => `${row.label}: ${row.note}`).join('\n'),
      general_notes: entry.generalNote,
      lens_clean: payloadCheck('payload.lens_clean'),
      sd_installed: payloadCheck('payload.sd_installed'),
      soak_start_at: localTime(entry.payloadTimes?.soakStartAt),
      soak_end_at: localTime(entry.payloadTimes?.soakEndAt),
      calibrated_at: localTime(entry.payloadTimes?.calibratedAt),
      planned_min: entry.plannedMinutes,
      actual_min: minutesFlown(entry.flightTimes),
      takeoff_at: localTime(entry.flightTimes?.takeoffAt),
      landing_at: localTime(entry.flightTimes?.landingAt),
    },
    items: entry.rows.map((row) => ({
      entry_id: entry.entryId,
      flight_id: entry.flightId,
      item_id: row.id,
      group: row.group,
      label: row.label,
      status: row.checked ? 'checked' : 'unchecked',
      note: row.note,
    })),
  };
}

function yesNo(checked: boolean): Cell {
  return checked ? 'yes' : 'no';
}

/** Minutes in the air, to one decimal. */
export function minutesFlown(times: FlightTimes | null): number | null {
  if (!times || times.takeoffAt === null || times.landingAt === null) return null;
  return Math.round((times.landingAt - times.takeoffAt) / (MINUTE / 10)) / 10;
}

function isPayload(row: Row): boolean {
  return row.id.startsWith('payload.');
}

/** Local time with its offset, like 2026-12-22T14:05:09TZ-8:00. */
function localTime(at: Timestamp | null | undefined): Cell {
  if (at == null) return null;
  const offset = -new Date(at).getTimezoneOffset();
  const local = new Date(at + offset * MINUTE).toISOString().slice(0, 19);
  const size = Math.abs(offset);
  return `${local}TZ${offset < 0 ? '-' : '+'}${Math.trunc(size / 60)}:${twoDigits(size % 60)}`;
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

export type LinedUp = { ok: true; cells: Cell[] } | { ok: false; missing: string[] };

/** A row's cells in the Sheet's own column order, or the columns the Sheet lacks. */
export function lineUp(headers: string[], row: SheetRow): LinedUp {
  const missing = Object.keys(row).filter((column) => !headers.includes(column));
  if (missing.length > 0) return { ok: false, missing };
  return { ok: true, cells: headers.map((header) => row[header] ?? null) };
}
