import { describe, it, expect } from "vitest";
import type { WaqfMark } from "@/lib/types";
import { judgeCut, passageOf, readStopMark, reviewPassage, type AyahStops } from "./waqf";

/** Build an ayah of `count` words with signs at the given positions. */
function ayah(number: number, count: number, marks: Record<number, WaqfMark> = {}): AyahStops {
  return {
    number,
    words: Array.from({ length: count }, (_, i) => ({ position: i + 1, stopMark: marks[i + 1] })),
  };
}

// 107:1-7 shape: ayah 4 ends with لا (Indo-Pak), the rest end cleanly.
const surah: AyahStops[] = [
  ayah(1, 4),
  ayah(2, 3),
  ayah(3, 5, { 2: "jaiz" }),
  ayah(4, 2, { 2: "la" }),
  ayah(5, 4, { 2: "mutlaq" }),
  ayah(6, 3),
  ayah(7, 2),
];

describe("readStopMark", () => {
  it("reads Uthmani and Indo-Pak signs", () => {
    expect(readStopMark("رَيْبَ ۛ")).toBe("muanaqa");
    expect(readStopMark("الۡقَيُّوۡمُۚ")).toBe("jaiz");
    expect(readStopMark("هُوَ​ؕ")).toBe("mutlaq");
  });

  it("lets لا in either script override a stop sign", () => {
    expect(readStopMark("لِّلْمُتَّقِينَ", "لِّلۡمُتَّقِيۡنَۙ")).toBe("la");
    expect(readStopMark("xۚ", "xۙ")).toBe("la");
  });

  it("returns undefined for plain words", () => {
    expect(readStopMark("ٱللَّهِ", undefined)).toBeUndefined();
  });
});

describe("judgeCut", () => {
  it("treats the surah edges as sound", () => {
    expect(judgeCut(surah, { ayah: 0, word: 0 }).severity).toBe("ok");
    expect(judgeCut(surah, { ayah: 7, word: 2 }).severity).toBe("ok");
  });

  it("accepts a plain ayah end", () => {
    expect(judgeCut(surah, { ayah: 2, word: 3 }).severity).toBe("ok");
  });

  it("flags an ayah end marked لا as high", () => {
    const verdict = judgeCut(surah, { ayah: 4, word: 2 });
    expect(verdict.severity).toBe("high");
    expect(verdict.mark).toBe("la");
  });

  it("rates a mid-ayah pause sign as soft", () => {
    expect(judgeCut(surah, { ayah: 3, word: 2 }).severity).toBe("soft");
    expect(judgeCut(surah, { ayah: 5, word: 2 }).severity).toBe("soft");
  });

  it("flags a mid-ayah cut with no sign as high", () => {
    expect(judgeCut(surah, { ayah: 3, word: 1 }).severity).toBe("high");
  });

  it("does not judge mid-ayah when word data is missing", () => {
    expect(judgeCut([{ number: 1 }, { number: 2 }], { ayah: 1, word: 1 }).severity).toBe("ok");
  });
});

describe("reviewPassage", () => {
  it("passes a passage between clean ayah ends", () => {
    const review = reviewPassage(surah, { fromAyah: 1, toAyah: 3 });
    expect(review.start.severity).toBe("ok");
    expect(review.end.severity).toBe("ok");
    expect(review.startFix).toBeUndefined();
    expect(review.endFix).toBeUndefined();
  });

  it("warns when ending on a لا ayah and offers to extend by one", () => {
    const review = reviewPassage(surah, { fromAyah: 1, toAyah: 4 });
    expect(review.end.severity).toBe("high");
    expect(review.endFix).toEqual({ fromAyah: 1, toAyah: 5, startWord: undefined, endWord: undefined });
  });

  it("warns when starting right after a لا ayah and offers to start earlier", () => {
    const review = reviewPassage(surah, { fromAyah: 5, toAyah: 7 });
    expect(review.start.severity).toBe("high");
    expect(review.startFix?.fromAyah).toBe(4);
  });

  it("rates a start after a ط sign as soft and suggests the ayah start", () => {
    const review = reviewPassage(surah, { fromAyah: 5, toAyah: 7, startWord: 3 });
    expect(review.start.severity).toBe("soft");
    expect(review.startFix).toEqual({ fromAyah: 4, toAyah: 7, startWord: undefined });
  });

  it("flags a partial end with no sign and suggests the ayah end", () => {
    const review = reviewPassage(surah, { fromAyah: 1, toAyah: 3, endWord: 1 });
    expect(review.end.severity).toBe("high");
    expect(review.endFix).toEqual({ fromAyah: 1, toAyah: 3, endWord: undefined });
  });
});

describe("passageOf", () => {
  it("spans the first to last selected ayah", () => {
    expect(passageOf([3, 4, 5], { startWord: 2, endWord: null })).toEqual({
      fromAyah: 3,
      toAyah: 5,
      startWord: 2,
      endWord: undefined,
    });
    expect(passageOf([])).toBeNull();
  });
});
