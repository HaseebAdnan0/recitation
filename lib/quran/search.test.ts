import { describe, expect, it } from "vitest";
import { getSurahs } from "@/lib/quran/api";
import { matchesSurah } from "@/lib/quran/search";

const found = (search: string) => getSurahs().filter((s) => matchesSurah(s, search)).map((s) => s.number);

describe("matchesSurah", () => {
  it("finds a surah by number, English name or Arabic name", () => {
    expect(found("67")).toEqual([67]);
    expect(found("al mulk")).toEqual([67]);
    expect(found("الملك")).toContain(67);
  });

  it("finds every surah when nothing is typed and none for an unknown word", () => {
    expect(found(" ")).toHaveLength(114);
    expect(found("zzz")).toEqual([]);
  });
});
