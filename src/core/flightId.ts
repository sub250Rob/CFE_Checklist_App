import type { AppState, Timestamp } from './types';

type LastNumbers = AppState['lastNumbers'];

export interface NextId {
  id: string;
  lastNumbers: LastNumbers;
}

/** The next free ID for an aircraft code today, and the numbers as they stand once it is used. */
export function nextFlightId(code: string, lastNumbers: LastNumbers, now: Timestamp): NextId {
  const day = `${code}-${localDay(now)}`;
  const number = (lastNumbers[day] ?? 0) + 1;
  return { id: `${day}-${twoDigits(number)}`, lastNumbers: { ...lastNumbers, [day]: number } };
}

/** The phone's local date as YYMMDD. */
function localDay(now: Timestamp): string {
  const date = new Date(now);
  return [date.getFullYear() % 100, date.getMonth() + 1, date.getDate()].map(twoDigits).join('');
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** True once any flight ID contains this code. */
export function isCodeUsed(code: string, lastNumbers: LastNumbers): boolean {
  return Object.keys(lastNumbers).some((day) => day.startsWith(`${code}-`));
}

/** The last numbers, raised to the highest found in these flight IDs and never lowered. Other text is ignored. */
export function raiseLastNumbers(lastNumbers: LastNumbers, flightIds: readonly string[]): LastNumbers {
  const raised = { ...lastNumbers };
  for (const id of flightIds) {
    const [, day, digits] = /^([A-Z0-9]{4}-\d{6})-(\d{2,})$/.exec(id) ?? [];
    if (Number(digits) > (raised[day] ?? 0)) raised[day] = Number(digits);
  }
  return raised;
}
