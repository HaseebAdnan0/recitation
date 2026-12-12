import { describe, expect, it } from "vitest";
import { HOP_SEC, type FeatureTrack } from "@/lib/clips/features";
import { findShorts, timelineStretches } from "@/lib/clips/shorts";
import type { AyahStops } from "@/lib/quran/waqf";
import type { TimelineSegment } from "@/lib/types";

const AYAH_MS = 8000;
const FRAMES = Math.ceil(300 / HOP_SEC);
const TRACK: FeatureTrack = {
  hopSec: HOP_SEC,
  loudnessDb: new Float32Array(FRAMES).fill(-20),
  pitch: new Float32Array(FRAMES).fill(20),
};
/** Twelve ayahs of four words; ayah 3 ends with لا. */
const STOPS: AyahStops[] = Array.from({ length: 12 }, (_, i) => ({
  number: i + 1,
  words: [1, 2, 3, 4].map((position) => ({ position, stopMark: position === 4 && i === 2 ? "la" : undefined })),
}));

/** Edges moved by hand, so they match no word times. */
function segment(ayah: number, patch: Partial<TimelineSegment> = {}): TimelineSegment {
  const startMs = ayah * AYAH_MS + 137;
  return {
    id: `s${ayah}`,
    sourceId: "src",
    verseKey: `2:${ayah}`,
    surah: 2,
    ayah,
    startMs,
    endMs: startMs + AYAH_MS - 41,
    words: [[1, startMs + 900, startMs + 2000]],
    ...patch,
  };
}

const timeline = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => segment(from + i));
const find = (segments: TimelineSegment[], length = { minSec: 15, maxSec: 30 }) =>
  findShorts({ segments, stops: new Map([[2, STOPS]]), tracks: new Map([["src", TRACK]]), length });

describe("findShorts", () => {
  it("keeps every segment exactly as it was timed", () => {
    const segments = timeline(1, 10);
    const before = structuredClone(segments);
    const shorts = find(segments);
    expect(shorts.length).toBeGreaterThan(0);
    for (const short of shorts) {
      for (const kept of short.segments) expect(segments).toContain(kept);
      const first = short.segments[0];
      const last = short.segments[short.segments.length - 1];
      expect(short.durationMs).toBe(last.endMs - first.startMs);
      expect(segments.slice(segments.indexOf(first), segments.indexOf(last) + 1)).toEqual(short.segments);
    }
    expect(segments).toEqual(before);
  });

  it("stays within the length asked for", () => {
    for (const { durationMs } of find(timeline(1, 10))) {
      expect(durationMs).toBeGreaterThanOrEqual(15_000);
      expect(durationMs).toBeLessThanOrEqual(30_000);
    }
  });

  it("never stops where the meaning runs on", () => {
    const shorts = find(timeline(1, 10));
    expect(shorts.some(({ segments }) => segments.at(-1)?.ayah === 3 || segments[0].ayah === 4)).toBe(false);
  });

  it("keeps the parts of a split ayah together", () => {
    const whole = segment(5);
    const splitMs = whole.startMs + 3000;
    const segments = [
      ...timeline(4, 4),
      { ...whole, endMs: splitMs },
      { ...whole, id: "s5b", startMs: splitMs },
      ...timeline(6, 8),
    ];
    for (const short of find(segments)) {
      expect([0, 2]).toContain(short.segments.filter(({ ayah }) => ayah === 5).length);
    }
  });
});

describe("timelineStretches", () => {
  it("parts the timeline at a removed ayah, another clip and another recording", () => {
    const segments = [
      ...timeline(1, 2),
      ...timeline(4, 5),
      segment(6, { clipId: "joined" }),
      segment(7, { clipId: "joined", sourceId: "other" }),
    ];
    expect(timelineStretches(segments).map((stretch) => stretch.map(({ ayah }) => ayah))).toEqual([[1, 2], [4, 5], [6], [7]]);
  });
});
