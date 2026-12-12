import { describe, expect, it } from "vitest";
import { buildCaptions, splitSpeech } from "@/lib/lectures/captions";

const spoken = (text: string, gapAfter: Record<number, number> = {}) => {
  let at = 0;
  return text.split(" ").map((word, i) => {
    const startMs = at;
    at += 300 + (gapAfter[i] ?? 0);
    return { text: word, startMs, endMs: startMs + 300 };
  });
};

describe("splitSpeech", () => {
  it("ends captions at sentences and pauses", () => {
    const captions = splitSpeech(spoken("Welcome everyone. Today we talk about prayer", { 4: 900 }));
    expect(captions.map(({ text }) => text)).toEqual(["Welcome everyone.", "Today we talk", "about prayer"]);
    expect(captions[2].startMs).toBe(2400);
  });

  it("never makes a caption too long to read", () => {
    const captions = splitSpeech(spoken(Array(60).fill("wonderful").join(" ")));
    expect(captions.every(({ text, startMs, endMs }) => text.length <= 84 && endMs - startMs <= 6000)).toBe(true);
    expect(captions.flatMap(({ text }) => text.split(" "))).toHaveLength(60);
  });

  it("ends a long caption at a comma", () => {
    const [first] = splitSpeech(spoken("The people who came before us were patient always, and they prayed"));
    expect(first.text).toBe("The people who came before us were patient always,");
  });
});

describe("buildCaptions", () => {
  const words = spoken("He said alpha beta gamma delta and then left");
  const part = { verseKey: "2:21", fromWord: 1, toWord: 4, wordStart: 2, wordEnd: 5 };

  it("puts a certain quote on its own caption", () => {
    const captions = buildCaptions(words, [{ isCertain: true, parts: [part], alternatives: [] }]);
    expect(captions.map(({ text }) => text)).toEqual(["He said", "alpha beta gamma delta", "and then left"]);
    expect(captions[1].quote).toEqual({ verseKey: "2:21", fromWord: 1, toWord: 4 });
    expect(captions[1].suggestions).toBeUndefined();
  });

  it("keeps an uncertain one as speech, with every ayah it may be to check", () => {
    const other = { ...part, verseKey: "7:59" };
    const [, unsure] = buildCaptions(words, [{ isCertain: false, parts: [part], alternatives: [[other]] }]);
    expect(unsure.quote).toBeUndefined();
    expect(unsure.suggestions).toEqual([
      { verseKey: "2:21", fromWord: 1, toWord: 4 },
      { verseKey: "7:59", fromWord: 1, toWord: 4 },
    ]);
  });

  it("cuts a long ayah into parts that cover every word once", () => {
    const long = spoken(Array(40).fill("w").join(" "));
    const captions = buildCaptions(long, [
      { isCertain: true, parts: [{ verseKey: "2:282", fromWord: 1, toWord: 40, wordStart: 0, wordEnd: 39 }], alternatives: [] },
    ]);
    expect(captions.map(({ quote }) => [quote?.fromWord, quote?.toWord])).toEqual([[1, 13], [14, 27], [28, 40]]);
  });

  it("never overlaps captions", () => {
    const captions = buildCaptions(spoken("One. Two. Three."), []);
    captions.slice(1).forEach(({ startMs }, i) => expect(startMs).toBeGreaterThanOrEqual(captions[i].endMs));
  });
});
