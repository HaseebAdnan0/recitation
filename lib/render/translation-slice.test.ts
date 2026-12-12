import { describe, expect, it } from "vitest";
import { sliceTranslation } from "@/lib/render/translation-slice";

const words = ["And hasten", "to", "forgiveness", "from", "your Lord", "and a garden"].map((translation, i) => ({
  position: i + 1,
  textUthmani: "",
  translation,
}));
const text = "And hasten to forgiveness from your Lord and a garden as wide as the heavens";

describe("sliceTranslation", () => {
  it("cuts where the meanings are", () => {
    expect(sliceTranslation(text, words, 1, 3)).toBe("And hasten to forgiveness");
    expect(sliceTranslation(text, words, 4, 5)).toBe("from your Lord");
  });

  it("gives everything for the whole ayah", () => {
    expect(sliceTranslation(text, words, 1, 6)).toBe(text);
  });

  it("splits a translation written without spaces", () => {
    const chinese = "一切赞颂全归真主，众世界的主至仁至慈";
    const parts = [sliceTranslation(chinese, words, 1, 3), sliceTranslation(chinese, words, 4, 6)];
    expect(parts).toEqual(["一切赞颂全归真主，", "众世界的主至仁至慈"]);
  });

  it("splits by length when no meanings match", () => {
    const parts = [sliceTranslation("uno dos tres, cuatro cinco seis", words, 1, 3), sliceTranslation("uno dos tres, cuatro cinco seis", words, 4, 6)];
    expect(parts).toEqual(["uno dos tres,", "cuatro cinco seis"]);
  });

  it("never gives nothing", () => {
    for (let i = 1; i <= 6; i++) expect(sliceTranslation("Two words", words, i, i)).not.toBe("");
  });
});
