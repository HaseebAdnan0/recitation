import { describe, expect, it } from "vitest";
import { coverRecording } from "@/lib/clips/cover-recording";
import type { VerseTiming, WordSegment } from "@/lib/types";

function ayah(number: number, startMs: number, endMs: number, wordCount = 2): VerseTiming {
  const words = Array.from({ length: wordCount }, (_, i): WordSegment => [i + 1, startMs, endMs]);
  return { verseKey: `3:${number}`, number, startMs, endMs, words };
}

const spans = (timings: VerseTiming[]) => timings.map((t) => [t.number, t.startMs, t.endMs]);
const word = (startMs: number) => ({ text: "x", startMs, endMs: startMs + 500 });

describe("coverRecording", () => {
  it("plays the whole recording with no gaps", () => {
    expect(spans(coverRecording([ayah(133, 4800, 60600), ayah(134, 70000, 97800)], [], 120000))).toEqual([
      [133, 0, 70000],
      [134, 70000, 120000],
    ]);
  });

  it("gives a repeated opening to the ayah it opens", () => {
    const heard = [word(95000), word(100000), word(111000)];
    expect(spans(coverRecording([ayah(134, 0, 97800), ayah(135, 111000, 174700)], heard, 174700))).toEqual([
      [134, 0, 100000],
      [135, 100000, 174700],
    ]);
  });

  it("drops ayahs too short to have been recited", () => {
    const timings = [ayah(142, 0, 376500), ayah(143, 376500, 376501, 11), ayah(144, 376501, 379100, 26)];
    expect(spans(coverRecording(timings, [], 388000))).toEqual([[142, 0, 388000]]);
  });
});
