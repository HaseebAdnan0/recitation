import { describe, expect, it } from "vitest";
import { restyledExport, type VideoContent } from "@/lib/render/assemble-video";
import type { ExportInput } from "@/lib/render/export-shared";
import { DEFAULT_CONFIG } from "@/lib/store";
import type { TimelineSegment } from "@/lib/types";

const segments: TimelineSegment[] = [1, 2, 3].map((ayah) => ({
  id: `s${ayah}`,
  sourceId: "src",
  clipId: "clip",
  verseKey: `1:${ayah}`,
  surah: 1,
  ayah,
  startMs: ayah * 5000,
  endMs: ayah * 5000 + 5000,
}));

const content: VideoContent = {
  segments,
  sources: { src: { id: "src", kind: "reciter", url: "", name: "", availableTimings: [] } },
  ayahs: new Map(segments.map(({ verseKey, ayah }) => [verseKey, { number: ayah, verseKey, arabic: `ayah ${ayah}` }])),
  translations: new Map([["1:2", "second"]]),
};

const style: ExportInput = {
  config: { ...DEFAULT_CONFIG, textSplit: "ayah", aspectRatio: "16:9", platform: "youtube-video", arabicSize: 90 },
  audioUrl: "audio",
  background: null,
  verses: [],
  timeline: { entries: [], audioStartMs: 0, audioEndMs: 0, durationMs: 99, endScreenMs: 3000 },
};

describe("restyledExport", () => {
  it("lays out only the video's own ayahs, in its own size", () => {
    const input = restyledExport(style, { ...content, segments: [segments[1]] }, { aspectRatio: "9:16", fileName: "b.mp4" });
    expect(input.config).toMatchObject({ aspectRatio: "9:16", platform: undefined, arabicSize: 90 });
    expect(input.verses).toMatchObject([{ arabic: "ayah 2", translation: "second", reference: "Al-Fatihah 1:2" }]);
    expect(input.compiledTimeline?.slices).toMatchObject([{ sourceStartMs: 10_000, sourceEndMs: 15_000 }]);
    expect(input).toMatchObject({ audioUrl: "audio", fileName: "b.mp4", timeline: { durationMs: 5000, endScreenMs: 3000 } });
  });

  it("leaves out the end screen when the project has none", () => {
    const plain = { ...style, timeline: { ...style.timeline, endScreenMs: undefined } };
    expect(restyledExport(plain, content, { aspectRatio: "1:1", fileName: "a.mp4" }).timeline.endScreenMs).toBeUndefined();
  });
});
