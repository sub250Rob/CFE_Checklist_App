export function notStored(error: unknown): string {
  return `The phone couldn't store that, so it isn't saved. (${wordsOf(error)})`;
}

export function wordsOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
