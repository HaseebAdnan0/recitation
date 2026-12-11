import { describe, expect, it } from "vitest";
import { scriptArabic, scriptFamily } from "@/lib/render/arabic-fonts";
import type { ScriptText } from "@/lib/types";

const word = (n: number, page = 1): ScriptText => ({
  uthmani: `u${n}`,
  indopak: `i${n}`,
  mushaf: `m${n}`,
  mushafPage: page,
});
const end: ScriptText = { ...word(9, 2), isAyahEnd: true };

describe("scriptArabic", () => {
  it("writes each word in the chosen script", () => {
    const { arabicWords, arabicFamilies } = scriptArabic(["a", "b"], [word(1), word(2)], "indopak");
    expect(arabicWords).toEqual(["i1", "i2"]);
    expect(arabicFamilies).toEqual([scriptFamily("indopak"), scriptFamily("indopak")]);
  });

  it("draws each mushaf word in the font of its page", () => {
    const { arabicWords, arabicFamilies } = scriptArabic(["a", "b"], [word(1, 3), word(2, 4)], "mushaf");
    expect(arabicWords).toEqual(["m1", "m2"]);
    expect(new Set(arabicFamilies).size).toBe(2);
  });

  it("draws the Indo-Pak end sign in Uthmani", () => {
    const { arabicWords, arabicFamilies } = scriptArabic(["a"], [word(1), end], "indopak");
    expect(arabicWords).toEqual(["i1", "u9"]);
    expect(arabicFamilies?.[1]).toBe(scriptFamily("uthmani"));
  });

  it("keeps plain Uthmani for words without script text", () => {
    const { arabicWords } = scriptArabic(["a", "b"], [word(1), undefined], "indopak");
    expect(arabicWords).toEqual(["i1", "b"]);
  });

  it("falls back to whole text when the words are unknown", () => {
    expect(scriptArabic(undefined, undefined, "mushaf")).toEqual({ arabicFamily: scriptFamily("uthmani") });
  });
});
