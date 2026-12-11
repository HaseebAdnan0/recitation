import { describe, expect, it } from "vitest";
import { buildPhraseScreens, groupPhrases, type PhraseContext } from "@/lib/render/phrases";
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
      ["a b c ۝١ d", 0, 4000],
      ["a b c ۝١ d", 4000, 6000],
      ["d e f", 6000, 9000],
    ]);
  });

  it("blinks between ayahs, but not where one phrase carries on into the next", () => {
    const continues = (spoken: SpokenWord[]) =>
      buildPhraseScreens([segment(1, 0, 4000), segment(2, 4000, 9000)], context(spoken)).map((screen) => Boolean(screen.continues));
    const first: SpokenWord[] = [["3:1", 1, 0, 1000], ["3:1", 2, 1000, 2000], ["3:1", 3, 2000, 3500]];
    expect(continues([...first, ["3:2", 1, 3995, 8000]])).toEqual([false, false]);
    expect(continues([...first, ["3:2", 1, 3600, 4500], ["3:2", 2, 4500, 8000]])).toEqual([false, true]);
  });

  it("does not keep the last phrase on screen into an ayah that starts after a silence", () => {
    const spoken: SpokenWord[] = [
      ["3:1", 1, 0, 1000],
      ["3:2", 1, 5000, 6000],
    ];
    expect(show([segment(1, 0, 2000), segment(2, 2000, 6000)], spoken)).toEqual([
      ["a b c", 0, 2000],
      ["d e f", 2000, 6000],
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

describe("groupPhrases", () => {
  const letters = "a b c d e f g h i j k l m n o".split(" ");
  const long = new Map([["3:1", ayah(1, letters.join(" "))]]);
  const longContext: PhraseContext = { ayahs: long, translations: null, spoken: new Map() };
  /** Words said a second each, with a silence in front of some of them. */
  const say = (positions: number[], silences: Record<number, number> = {}): SpokenWord[] => {
    let at = 0;
    return positions.map((position, i) => {
      const startMs = at + (silences[i] ?? 0);
      at = startMs + 1000;
      return ["3:1", position, startMs, at];
    });
  };
  const phrasesOf = (words: SpokenWord[]) => groupPhrases(words, longContext).map((phrase) => phrase.words.map(([, position]) => letters[position - 1]).join(""));
  const upTo = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

  it("follows a reciter who stops every five words and never goes back", () => {
    expect(phrasesOf(say(upTo(15), { 5: 700, 10: 700 }))).toEqual(["abcde", "fghij", "klmno"]);
  });

  it("keeps two very short breaths together", () => {
    expect(phrasesOf(say(upTo(6), { 3: 1500 }))).toEqual(["abcdef"]);
  });

  it("is not fooled by a held letter", () => {
    expect(phrasesOf(say(upTo(8), { 4: 800 }))).toEqual(["abcdefgh"]);
  });

  it("stops where a long stop leaves four words", () => {
    expect(phrasesOf(say(upTo(10), { 6: 1200 }))).toEqual(["abcdef", "ghij"]);
  });

  it("shows a repeat again, then what comes after it", () => {
    const six = upTo(6);
    const words = say([...six, ...six, ...upTo(12)]);
    expect(phrasesOf(words)).toEqual(["abcdef", "abcdef", "abcdef", "ghijkl"]);
  });
});
