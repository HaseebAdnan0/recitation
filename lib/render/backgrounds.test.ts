import { describe, expect, it } from "vitest";
import { compileTimeline } from "@/lib/render/audio-fades";
import { backgroundRuns, screenBackgrounds } from "@/lib/render/backgrounds";
import type { BackgroundAsset, TimelineSegment } from "@/lib/types";

const asset = (url: string): BackgroundAsset => ({
  id: url,
  source: "pexels",
  type: "video",
  previewImage: url,
  url,
  width: 1,
  height: 1,
});
const segment = (ayah: number, background?: BackgroundAsset): TimelineSegment => ({
  id: `s${ayah}`,
  sourceId: "src",
  verseKey: `1:${ayah}`,
  surah: 1,
  ayah,
  startMs: (ayah - 1) * 1000,
  endMs: ayah * 1000,
  background,
});
const runsOf = (segments: TimelineSegment[], main: BackgroundAsset | null) => {
  const timeline = compileTimeline(segments.map((s) => ({ ...s, number: s.ayah, segmentId: s.id })));
  return backgroundRuns(timeline, screenBackgrounds(timeline, segments, main)).map(
    ({ background, startMs, endMs }) => [background?.url, startMs, endMs],
  );
};

describe("backgroundRuns", () => {
  it("is one run when every ayah uses the video's background", () => {
    expect(runsOf([segment(1), segment(2)], asset("main"))).toEqual([["main", 0, 2000]]);
  });

  it("joins neighbours with the same background and returns to the video's", () => {
    const own = asset("own");
    expect(runsOf([segment(1), segment(2, own), segment(3, own), segment(4)], asset("main"))).toEqual([
      ["main", 0, 1000],
      ["own", 1000, 3000],
      ["main", 3000, 4000],
    ]);
  });

  it("has none where only some ayahs have a background", () => {
    expect(runsOf([segment(1), segment(2, asset("own"))], null)).toEqual([
      [undefined, 0, 1000],
      ["own", 1000, 2000],
    ]);
  });
});
