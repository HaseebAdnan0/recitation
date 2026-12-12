import { describe, expect, it } from "vitest";
import { canSplit, planJobs, splitByAyahs, videoName } from "@/lib/batch/jobs";
import type { StudioSource, TimelineSegment } from "@/lib/types";

let nextId = 0;
function segment(surah: number, ayah: number): TimelineSegment {
  return { id: `s${nextId++}`, sourceId: "src", verseKey: `${surah}:${ayah}`, surah, ayah, startMs: ayah * 1000, endMs: ayah * 1000 + 900 };
}
const ayahs = (surah: number, ...numbers: number[]) => numbers.map((n) => segment(surah, n));
const numbersOf = (videos: TimelineSegment[][]) => videos.map((video) => video.map(({ ayah }) => ayah));

describe("splitByAyahs", () => {
  it("keeps the timeline whole when not splitting", () => {
    const segments = ayahs(1, 1, 2, 3);
    expect(splitByAyahs(segments, null)).toEqual([segments]);
  });

  it("makes one video per ayah", () => {
    expect(numbersOf(splitByAyahs(ayahs(1, 1, 2, 3), 1))).toEqual([[1], [2], [3]]);
  });

  it("puts the ayahs left over in a shorter last video", () => {
    expect(numbersOf(splitByAyahs(ayahs(1, 1, 2, 3, 4, 5, 6, 7), 3))).toEqual([[1, 2, 3], [4, 5, 6], [7]]);
  });

  it("keeps a repeated ayah with its first time", () => {
    expect(numbersOf(splitByAyahs(ayahs(1, 1, 1, 2, 2, 3), 2))).toEqual([[1, 1, 2, 2], [3]]);
  });

  it("starts a new video at a jump or another surah", () => {
    expect(numbersOf(splitByAyahs([...ayahs(2, 1, 2, 3, 10, 11), ...ayahs(3, 12)], 2))).toEqual([[1, 2], [3], [10, 11], [12]]);
  });

  it("has nothing to make from an empty timeline", () => {
    expect(splitByAyahs([], null)).toEqual([]);
  });
});

describe("canSplit", () => {
  const source = (patch: Partial<StudioSource>): Record<string, StudioSource> => ({
    src: { id: "src", kind: "custom", url: "", name: "", availableTimings: [], ...patch },
  });

  it("splits library recitations only", () => {
    expect(canSplit(ayahs(1, 1, 2), source({ kind: "reciter" }))).toBe(true);
    expect(canSplit(ayahs(1, 1, 2), source({ kind: "archive" }))).toBe(true);
    expect(canSplit(ayahs(1, 1, 2), source({ hasPublishedTimes: true }))).toBe(true);
    expect(canSplit(ayahs(1, 1, 2), source({}))).toBe(false);
    expect(canSplit(ayahs(1, 1, 2), {})).toBe(false);
  });

  it("has nothing to split in one ayah", () => {
    expect(canSplit(ayahs(1, 1, 1), source({ kind: "reciter" }))).toBe(false);
  });
});

describe("videoName", () => {
  it("names the surah, ayahs and size", () => {
    expect(videoName(ayahs(1, 1, 2, 3), "9:16")).toBe("Al-Fatihah_1-3_9x16");
    expect(videoName(ayahs(1, 5), "1:1")).toBe("Al-Fatihah_5_1x1");
  });

  it("only uses characters every system allows", () => {
    expect(videoName(ayahs(3, 1), "4:5")).toMatch(/^[\w-]+$/);
  });

  it("counts a repeated ayah once", () => {
    expect(videoName(ayahs(1, 1, 2, 2, 3), "16:9")).toBe("Al-Fatihah_1-3_16x9");
  });

  it("leaves out passages past the third", () => {
    expect(videoName(ayahs(2, 1, 5, 9, 13), "16:9")).toBe("Al-Baqarah_1_Al-Baqarah_5_Al-Baqarah_9_and-more_16x9");
  });
});

describe("planJobs", () => {
  it("makes every video in every size", () => {
    const jobs = planJobs(ayahs(1, 1, 2, 3), { sizes: ["16:9", "9:16"], ayahsPerVideo: 2 });
    expect(jobs.map(({ fileName }) => fileName)).toEqual([
      "Al-Fatihah_1-2_16x9.mp4",
      "Al-Fatihah_3_16x9.mp4",
      "Al-Fatihah_1-2_9x16.mp4",
      "Al-Fatihah_3_9x16.mp4",
    ]);
    expect(jobs[0].label).toBe("Al-Fatihah 1 to 2");
  });

  it("gives an ayah that comes back later its own file name", () => {
    const jobs = planJobs(ayahs(1, 1, 2, 1), { sizes: ["1:1"], ayahsPerVideo: 1 });
    expect(new Set(jobs.map(({ id }) => id)).size).toBe(3);
    expect(jobs[2].fileName).toBe("Al-Fatihah_1_1x1_2.mp4");
  });

  it("makes nothing without a size", () => {
    expect(planJobs(ayahs(1, 1), { sizes: [], ayahsPerVideo: null })).toEqual([]);
  });
});
