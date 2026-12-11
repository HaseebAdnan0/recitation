import { describe, expect, it } from "vitest";
import { buildPhraseScreens, type PhraseContext } from "@/lib/render/phrases";
import type { Ayah, SpokenWord, TimelineSegment } from "@/lib/types";

const ayah = (number: number, text: string): Ayah => ({
  number,
  verseKey: `3:${number}`,
  arabic: text,
  words: text.split(" ").map((textUthmani, i) => ({ position: i + 1, textUthmani })),
});
const segment = (number: number, startMs: number, endMs: number): TimelineSegment => ({
  id: `s${number}`,
  sourceId: "src",
  verseKey: `3:${number}`,
  surah: 3,
  ayah: number,
  startMs,
  endMs,
});
const ayahs = new Map([ayah(1, "a b c"), ayah(2, "d e f")].map((a) => [a.verseKey, a]));
const context = (spoken: SpokenWord[]): PhraseContext => ({ ayahs, translations: null, spoken: new Map([["src", spoken]]) });
const show = (segments: TimelineSegment[], spoken: SpokenWord[]) =>
  buildPhraseScreens(segments, context(spoken)).map(({ arabic, startMs, endMs }) => [arabic, startMs, endMs]);

describe("buildPhraseScreens", () => {
  it("runs a phrase into the next ayah, then shows the repeat on its own", () => {
    const spoken: SpokenWord[] = [
      ["3:1", 1, 0, 1000],
      ["3:1", 2, 2000, 3000],
      ["3:1", 3, 3000, 4000],
      ["3:2", 1, 4000, 5000],
      ["3:2", 1, 6000, 7000],
      ["3:2", 2, 7000, 8000],
    ];
    expect(show([segment(1, 0, 4000), segment(2, 4000, 9000)], spoken)).toEqual([
      ["a", 0, 2000],
      ["b c ۝ d", 2000, 4000],
      ["b c ۝ d", 4000, 6000],
      ["d e", 6000, 9000],
    ]);
  });

  it("does not keep the last phrase on screen into an ayah that starts after a silence", () => {
    const spoken: SpokenWord[] = [
      ["3:1", 1, 0, 1000],
      ["3:2", 1, 5000, 6000],
    ];
    expect(show([segment(1, 0, 2000), segment(2, 2000, 6000)], spoken)).toEqual([
      ["a", 0, 2000],
      ["d", 2000, 6000],
    ]);
  });

  it("spaces words evenly when nothing was transcribed", () => {
    expect(show([segment(1, 0, 3000)], [])).toEqual([["a b c", 0, 3000]]);
  });

  it("keeps estimated phrases inside their ayahs", () => {
    expect(show([segment(1, 0, 3000), segment(2, 3000, 6000)], [])).toEqual([
      ["a b c", 0, 3000],
      ["d e f", 3000, 6000],
    ]);
  });

  it("shows the chosen ayah when it is not the one heard", () => {
    expect(show([segment(2, 0, 3000)], [["3:1", 1, 0, 1000]])).toEqual([["d e f", 0, 3000]]);
  });
});
