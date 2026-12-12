import { describe, expect, it } from "vitest";
import { needsTranslation } from "@/lib/lectures/captions";
import { readTranslatedLines } from "@/lib/lectures/translate";

describe("readTranslatedLines", () => {
  it("puts lines back in order", () => {
    const answer = '```json\n{"lines":[{"id":1,"translation":"two"},{"id":0,"translation":"one"}]}\n```';
    expect(readTranslatedLines(answer, 2)).toEqual(["one", "two"]);
  });

  it("refuses an answer with a line missing", () => {
    expect(() => readTranslatedLines('{"lines":[{"id":0,"translation":"one"}]}', 2)).toThrow();
  });
});

describe("needsTranslation", () => {
  const caption = { id: "1", startMs: 0, endMs: 1, text: "قال الله" };
  it("skips ayahs, which have a published translation", () => {
    expect(needsTranslation(caption)).toBe(true);
    expect(needsTranslation({ ...caption, quote: { verseKey: "112:1", fromWord: 1, toWord: 4 } })).toBe(false);
  });
});
