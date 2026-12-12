import { describe, expect, it } from "vitest";
import { needsTranslation } from "@/lib/lectures/captions";
import { readTranslatedLines } from "@/lib/lectures/translate";

describe("readTranslatedLines", () => {
  it("puts lines back in order", () => {
    const answer = '```json\n{"lines":[{"id":1,"english":"two"},{"id":0,"english":"one"}]}\n```';
    expect(readTranslatedLines(answer, 2)).toEqual(["one", "two"]);
  });

  it("refuses an answer with a line missing", () => {
    expect(() => readTranslatedLines('{"lines":[{"id":0,"english":"one"}]}', 2)).toThrow();
  });
});

describe("needsTranslation", () => {
  const caption = { id: "1", startMs: 0, endMs: 1, text: "قال الله" };
  it("skips ayahs and English", () => {
    expect(needsTranslation(caption)).toBe(true);
    expect(needsTranslation({ ...caption, text: "Thank you, everyone." })).toBe(false);
    expect(needsTranslation({ ...caption, quote: { verseKey: "112:1", fromWord: 1, toWord: 4 } })).toBe(false);
  });
});
