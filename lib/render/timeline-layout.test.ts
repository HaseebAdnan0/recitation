import { describe, expect, it } from "vitest";
import { compileTimeline } from "@/lib/render/audio-fades";
import { laneToScene, layoutTimeline, sceneToLane } from "@/lib/render/timeline-layout";
import type { StudioSource, TimelineSegment } from "@/lib/types";

function segment(ayah: number, startMs: number, endMs: number, clipId = "clip"): TimelineSegment {
  return { id: `seg-${ayah}`, sourceId: "src", verseKey: `3:${ayah}`, surah: 3, ayah, startMs, endMs, clipId };
}

function layoutOf(segments: TimelineSegment[], source: Partial<StudioSource> = {}) {
  const timeline = compileTimeline(segments.map((s) => ({ ...s, number: s.ayah, segmentId: s.id })));
  const src: StudioSource = { id: "src", kind: "custom", url: "", name: "", durationMs: 100_000, availableTimings: [], ...source };
  return layoutTimeline(timeline, segments, { src });
}

const spans = (layout: ReturnType<typeof layoutOf>) => layout.cuts.map((c) => [c.startMs, c.endMs]);

describe("layoutTimeline", () => {
  it("finds what the video leaves out", () => {
    const layout = layoutOf([segment(133, 5000, 50_000), segment(134, 58_000, 98_000)]);
    expect(spans(layout)).toEqual([[0, 5000], [50_000, 58_000], [98_000, 100_000]]);
    expect(layout.cuts[1]).toMatchObject({ beforeId: "seg-133", afterId: "seg-134" });
    expect(layout.durationMs).toBe(100_000);
  });

  it("leaves pauses that still play alone", () => {
    expect(spans(layoutOf([segment(133, 0, 50_000), segment(134, 52_000, 100_000)]))).toEqual([]);
  });

  it("doesn't call audio cut when it plays elsewhere", () => {
    const segments = [segment(133, 0, 30_000), segment(135, 60_000, 100_000), segment(134, 30_000, 60_000)];
    expect(spans(layoutOf(segments))).toEqual([]);
  });

  it("ignores a reciter's file and separate clips", () => {
    expect(spans(layoutOf([segment(133, 5000, 50_000)], { kind: "reciter" }))).toEqual([]);
    expect(spans(layoutOf([segment(133, 0, 40_000, "a"), segment(134, 60_000, 100_000, "b")]))).toEqual([]);
  });

  it("maps between the video and the lane around a cut", () => {
    const layout = layoutOf([segment(133, 0, 50_000), segment(134, 58_000, 100_000)]);
    expect(sceneToLane(layout, 50_000, "end")).toBe(50_000);
    expect(sceneToLane(layout, 50_000, "start")).toBe(58_000);
    expect([40_000, 54_000, 60_000].map((ms) => laneToScene(layout, ms))).toEqual([40_000, 50_000, 52_000]);
  });
});
