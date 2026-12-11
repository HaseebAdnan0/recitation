import { describe, expect, it } from "vitest";
import { textStateAt } from "@/lib/render/text-state";
import type { Timeline, TimelineEntry } from "@/lib/render/timing";

const entry = (index: number, patch: Partial<TimelineEntry> = {}): TimelineEntry => ({
  index,
  verseKey: "3:133",
  number: 133,
  startMs: index * 4000,
  endMs: (index + 1) * 4000,
  ...patch,
});
const timeline = (...entries: TimelineEntry[]): Timeline => ({
  entries,
  audioStartMs: 0,
  audioEndMs: entries.length * 4000,
  durationMs: entries.length * 4000,
});

describe("textStateAt", () => {
  it("fades out before a change and in after it", () => {
    const shown = timeline(entry(0), entry(1));
    expect(textStateAt(shown, 2000)).toEqual({ index: 0, word: null, opacity: 1 });
    expect(textStateAt(shown, 3999).opacity).toBe(0);
    expect(textStateAt(shown, 4000)).toEqual({ index: 1, word: null, opacity: 0 });
    expect(textStateAt(shown, 4400).opacity).toBe(1);
  });

  it("brings in the end screen after the recitation", () => {
    const shown = { ...timeline(entry(0)), endScreenMs: 3000 };
    expect(textStateAt(shown, 4000).endScreen).toBeUndefined();
    expect(textStateAt(shown, 4500).endScreen).toBe(0.5);
    expect(textStateAt(shown, 6900).endScreen).toBe(1);
  });

  it("holds still where the same words carry on", () => {
    const shown = timeline(entry(0), entry(1, { continues: true }));
    expect([3999, 4000].map((ms) => textStateAt(shown, ms).opacity)).toEqual([1, 1]);
  });

  it("follows the word being said, back as well as forward", () => {
    const shown = timeline(entry(0, { wordTimes: [[0, 500], [1, 1000], [0, 1500]] }));
    expect([0, 600, 1200, 1800].map((ms) => textStateAt(shown, ms).word)).toEqual([null, 0, 1, 0]);
  });
});
