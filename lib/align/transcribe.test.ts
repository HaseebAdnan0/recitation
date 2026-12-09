import { describe, expect, it } from "vitest";
import { PIECE_MS, PIECE_OVERLAP_MS, pieceSpans } from "./pieces";
import { mergePieceWords } from "./transcribe";

const word = (text: string, startMs: number) => ({ text, startMs, endMs: startMs + 400, confidence: 1 });

describe("pieceSpans", () => {
  it("cuts a recording into overlapping pieces that cover all of it", () => {
    const spans = pieceSpans(2 * PIECE_MS + 60_000);
    expect(spans).toEqual([
      { startMs: 0, endMs: PIECE_MS + PIECE_OVERLAP_MS },
      { startMs: PIECE_MS, endMs: 2 * PIECE_MS + PIECE_OVERLAP_MS },
      { startMs: 2 * PIECE_MS, endMs: 2 * PIECE_MS + 60_000 },
    ]);
  });

  it("keeps a short recording in one piece", () => {
    expect(pieceSpans(90_000)).toEqual([{ startMs: 0, endMs: 90_000 }]);
  });
});

describe("mergePieceWords", () => {
  it("shifts words onto the recording's timeline and counts overlap words once", () => {
    const boundary = PIECE_MS + PIECE_OVERLAP_MS / 2;
    const first = { offsetMs: 0, words: [word("a", 1000), word("b", boundary - 1000), word("c", boundary + 1000)] };
    // The second piece hears "b" and "c" again at the start of its overlap.
    const second = { offsetMs: PIECE_MS, words: [word("b", PIECE_OVERLAP_MS / 2 - 1000), word("c", PIECE_OVERLAP_MS / 2 + 1000), word("d", 60_000)] };
    const merged = mergePieceWords([second, first]);
    expect(merged.map((w) => w.text)).toEqual(["a", "b", "c", "d"]);
    expect(merged.map((w) => w.startMs)).toEqual([1000, boundary - 1000, boundary + 1000, PIECE_MS + 60_000]);
  });
});
