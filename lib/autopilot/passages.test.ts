import { describe, expect, it } from "vitest";
import { nextPassages, PASSAGE_SETS, passagesOfSet, passageTitle, splitSurah, type PassageSet } from "@/lib/autopilot/passages";
import { ayahCount } from "@/lib/quran/segments";
import { range } from "@/lib/utils";

const passagesOf = (passageSet: PassageSet, maxAyahs = 10, surah: number | null = null) =>
  passagesOfSet({ passageSet, surah, maxAyahs });

describe("splitSurah", () => {
  it("keeps a short surah whole", () => {
    expect(splitSurah(112, 10)).toEqual([{ surah: 112, fromAyah: 1, toAyah: 4 }]);
  });

  it("splits a long one into even parts", () => {
    expect(splitSurah(78, 15)).toEqual([
      { surah: 78, fromAyah: 1, toAyah: 13 },
      { surah: 78, fromAyah: 14, toAyah: 26 },
      { surah: 78, fromAyah: 27, toAyah: 40 },
    ]);
  });

  it("covers every ayah once and keeps to the limit", () => {
    for (const surah of [2, 18, 36, 67, 114]) {
      for (const maxAyahs of [3, 7, 20]) {
        const parts = splitSurah(surah, maxAyahs);
        expect(parts.flatMap(({ fromAyah, toAyah }) => range(fromAyah, toAyah))).toEqual(range(1, ayahCount(surah)));
        expect(Math.max(...parts.map(({ fromAyah, toAyah }) => toAyah - fromAyah + 1))).toBeLessThanOrEqual(maxAyahs);
      }
    }
  });
});

describe("passagesOfSet", () => {
  it("has every surah of Juz Amma in order", () => {
    expect([...new Set(passagesOf("juz-amma").map(({ surah }) => surah))]).toEqual(range(78, 114));
  });

  it("has one video for each of the last ten surahs", () => {
    expect(passagesOf("last-ten").map(({ surah }) => surah)).toEqual(range(105, 114));
  });

  it("uses the chosen surah", () => {
    expect(passagesOf("surah", 20, 19).every(({ surah }) => surah === 19)).toBe(true);
  });

  it("names only ayahs that exist, and each passage once", () => {
    for (const set of PASSAGE_SETS) {
      const passages = passagesOf(set, 10, 1);
      for (const { surah, fromAyah, toAyah } of passages) {
        expect(fromAyah).toBeGreaterThanOrEqual(1);
        expect(toAyah).toBeGreaterThanOrEqual(fromAyah);
        expect(toAyah).toBeLessThanOrEqual(ayahCount(surah));
      }
      expect(new Set(passages.map((passage) => JSON.stringify(passage))).size).toBe(passages.length);
    }
  });
});

describe("nextPassages", () => {
  const set = passagesOf("last-ten");

  it("goes in order and repeats only once the set runs out", () => {
    expect(nextPassages(set, 12, [])).toEqual([...set, ...set.slice(0, 2)]);
  });

  it("carries on from what was planned before", () => {
    expect(nextPassages(set, 2, set.slice(0, 3))).toEqual(set.slice(3, 5));
    expect(nextPassages(set, 2, [...set, set[0]])).toEqual(set.slice(1, 3));
  });
});

describe("passageTitle", () => {
  it("names a whole surah, or the ayahs of a part", () => {
    expect(passageTitle({ surah: 114, fromAyah: 1, toAyah: 6 })).toBe("Surah An-Nas");
    expect(passageTitle({ surah: 67, fromAyah: 1, toAyah: 10 })).toBe("Al-Mulk 1 to 10");
  });
});
