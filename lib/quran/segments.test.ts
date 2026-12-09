import { describe, expect, it } from "vitest";
import { longestSegment, segmentsOfSpan, segmentsOfTimings, spansOfSegments } from "@/lib/quran/segments";

const timing = (verseKey: string) => ({
  verseKey,
  number: Number(verseKey.split(":")[1]),
  startMs: 0,
  endMs: 1,
});

describe("segmentsOfSpan", () => {
  it("keeps a span inside one surah whole", () => {
    expect(segmentsOfSpan({ start: { surah: 33, ayah: 1 }, end: { surah: 33, ayah: 33 } })).toEqual([
      { surah: 33, fromAyah: 1, toAyah: 33 },
    ]);
  });

  it("splits a span that runs into the next surahs", () => {
    expect(segmentsOfSpan({ start: { surah: 1, ayah: 1 }, end: { surah: 3, ayah: 10 } })).toEqual([
      { surah: 1, fromAyah: 1, toAyah: 7 },
      { surah: 2, fromAyah: 1, toAyah: 286 },
      { surah: 3, fromAyah: 1, toAyah: 10 },
    ]);
  });
});

describe("spansOfSegments", () => {
  it("joins continuous surahs and keeps jumps apart", () => {
    expect(
      spansOfSegments([
        { surah: 1, fromAyah: 1, toAyah: 7 },
        { surah: 2, fromAyah: 1, toAyah: 10 },
        { surah: 33, fromAyah: 1, toAyah: 33 },
      ]),
    ).toEqual([
      { start: { surah: 1, ayah: 1 }, end: { surah: 2, ayah: 10 } },
      { start: { surah: 33, ayah: 1 }, end: { surah: 33, ayah: 33 } },
    ]);
  });
});

describe("segmentsOfTimings", () => {
  it("separates surahs, jumps and repeats", () => {
    const segments = segmentsOfTimings(["1:6", "1:7", "3:102", "3:103", "1:6", "1:7"].map(timing));
    expect(segments).toEqual([
      { surah: 1, fromAyah: 6, toAyah: 7 },
      { surah: 3, fromAyah: 102, toAyah: 103 },
      { surah: 1, fromAyah: 6, toAyah: 7 },
    ]);
    expect(longestSegment(segments)).toEqual(segments[0]);
  });
});
