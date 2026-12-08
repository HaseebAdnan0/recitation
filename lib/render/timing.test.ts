import { describe, it, expect } from "vitest";
import type { VerseTiming } from "@/lib/types";
import { canTrim, clipTimings, offsetTimings, trimTimings } from "./timing";

const timings: VerseTiming[] = [
  {
    verseKey: "2:2",
    number: 2,
    startMs: 7600,
    endMs: 16600,
    words: [
      [1, 7600, 8500],
      [2, 8500, 9400],
      [3, 9400, 9800],
      [4, 9800, 10300],
    ],
  },
  { verseKey: "2:3", number: 3, startMs: 16600, endMs: 30000, words: [[1, 16600, 17500], [2, 17500, 19000]] },
];

describe("trimTimings", () => {
  it("leaves untrimmed passages alone", () => {
    expect(trimTimings(timings, {})).toEqual(timings);
  });

  it("starts the first ayah at the chosen word and ends the last at its word", () => {
    const out = trimTimings(timings, { startWord: 3, endWord: 1 });
    expect(out[0].startMs).toBe(9400);
    expect(out[0].endMs).toBe(16600);
    expect(out[1].endMs).toBe(17500);
  });

  it("trims both edges of a single ayah", () => {
    const out = trimTimings([timings[0]], { startWord: 2, endWord: 3 });
    expect(out[0]).toMatchObject({ startMs: 8500, endMs: 9800 });
  });

  it("keeps the ayah whole when the word has no segment", () => {
    const out = trimTimings(timings, { startWord: 9 });
    expect(out[0].startMs).toBe(7600);
    expect(canTrim(timings, { startWord: 9 })).toBe(false);
    expect(canTrim(timings, { startWord: 2, endWord: 2 })).toBe(true);
  });
});

describe("offsetTimings", () => {
  it("shifts ayah and word times, clamping at zero", () => {
    const [first] = offsetTimings(timings, 8000);
    expect(first).toMatchObject({ startMs: 0, endMs: 8600 });
    expect(first.words?.[0]).toEqual([1, 0, 500]);
    expect(first.words?.[1]).toEqual([2, 500, 1400]);
  });
});

describe("clipTimings", () => {
  it("stretches the edge ayahs to the clip's own edges", () => {
    const out = clipTimings(timings, { startMs: 7000, endMs: 31000 }, {});
    expect([out[0].startMs, out[0].endMs]).toEqual([0, 9600]);
    expect([out[1].startMs, out[1].endMs]).toEqual([9600, 24000]);
  });

  it("keeps a hand-adjusted start when the clip begins mid-ayah", () => {
    const out = clipTimings(timings, { startMs: 9300, endMs: 30000 }, { startWord: 3 });
    expect(trimTimings(out, { startWord: 3 })[0].startMs).toBe(0);
  });

  it("drops ayahs the clip no longer reaches", () => {
    expect(clipTimings(timings, { startMs: 7600, endMs: 16000 }, {}).map((t) => t.number)).toEqual([2]);
  });
});
