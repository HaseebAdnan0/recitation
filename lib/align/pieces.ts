// How long recordings are cut for transcription. Shared by the browser, which
// cuts the audio, and the server, which joins the pieces' words.

/** Length of each piece sent for transcription. */
export const PIECE_MS = 10 * 60 * 1000;
/** Each piece runs on this far into the next, so no word is cut in half. */
export const PIECE_OVERLAP_MS = 5000;

/** Start and end of every piece of a recording, in milliseconds. */
export function pieceSpans(durationMs: number): Array<{ startMs: number; endMs: number }> {
  const spans: Array<{ startMs: number; endMs: number }> = [];
  for (let startMs = 0; startMs < durationMs; startMs += PIECE_MS) {
    spans.push({ startMs, endMs: Math.min(durationMs, startMs + PIECE_MS + PIECE_OVERLAP_MS) });
  }
  return spans;
}
