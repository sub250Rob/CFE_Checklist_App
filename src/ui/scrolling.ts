/** A stretch of a scrolling page, measured from the top of its content. */
export interface Span {
  top: number;
  height: number;
}

const ROOM = 16;
/** About an inch on an iPhone screen, in points. */
const INCH = 150;

/** Where to scroll so a field is in view with some room around it. Null when it is already. */
export function scrollToShow(field: Span, inView: Span): number | null {
  const bottom = field.top + field.height + ROOM;
  if (bottom > inView.top + inView.height) return bottom - inView.height;
  if (field.top - ROOM < inView.top) return Math.max(0, field.top - ROOM);
  return null;
}

/** Where to scroll so a row sits about an inch below the top. */
export function scrollToRow(top: number): number {
  return Math.max(0, top - INCH);
}
