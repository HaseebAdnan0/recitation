// How long recordings are cut for transcription. Shared by the browser, which
// cuts the audio, and the server, which joins the pieces' words.

/** Length of each piece sent for transcription. */
export const PIECE_MS = 10 * 60 * 1000;
/** Each piece runs on this far into the next, so no word is cut in half. */
export const PIECE_OVERLAP_MS = 5000;

/** Start and end of every piece of a recording, in milliseconds. */
export function pieceSpans(durationMs: number, pieceMs = PIECE_MS): Array<{ startMs: number; endMs: number }> {
  const spans: Array<{ startMs: number; endMs: number }> = [];
  for (let startMs = 0; startMs < durationMs; startMs += pieceMs) {
    spans.push({ startMs, endMs: Math.min(durationMs, startMs + pieceMs + PIECE_OVERLAP_MS) });
  }
  return spans;
}

/** Minutes a recording counts for, each piece's overlap included. */
export function billedMinutes(durationMs: number): number {
  const billedMs = pieceSpans(durationMs).reduce((total, { startMs, endMs }) => total + endMs - startMs, 0);
  return Math.ceil(billedMs / 60_000);
}
