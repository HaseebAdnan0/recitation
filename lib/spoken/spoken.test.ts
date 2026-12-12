import { describe, expect, it } from "vitest";
import { configForPlan } from "@/lib/plans/studio-config";
import { projectScreens, projectTimeline, type VideoContent } from "@/lib/render/assemble-video";
import { activeEntryAtSceneMs, recitationPositionAtSceneMs, sourcePositionAtSceneMs } from "@/lib/render/audio-fades";
import { layoutTimeline } from "@/lib/render/timeline-layout";
import { recordingUrl, voiceOf, voicesFor } from "@/lib/spoken/voices";
import { DEFAULT_CONFIG } from "@/lib/store";
import type { TimelineSegment } from "@/lib/types";

const PAUSE_MS = 400;
const GAP_MS = 300;

const segments: TimelineSegment[] = [1, 2].map((ayah) => ({
  id: `s${ayah}`,
  sourceId: "src",
  clipId: "clip",
  verseKey: `1:${ayah}`,
  surah: 1,
  ayah,
  startMs: ayah * 5000,
  endMs: ayah * 5000 + 5000 - GAP_MS,
}));

const spoken = new Map([
  ["1:1", { sourceId: "voice:1", url: "blob:1", durationMs: 2000 }],
  ["1:2", { sourceId: "voice:2", url: "blob:2", durationMs: 3000 }],
]);

const content: VideoContent = {
  segments,
  sources: { src: { id: "src", kind: "custom", url: "", name: "", availableTimings: [], durationMs: 60_000 } },
  ayahs: new Map(segments.map(({ verseKey, ayah }) => [verseKey, { number: ayah, verseKey, arabic: `ayah ${ayah}` }])),
  translations: new Map([["1:1", "first"], ["1:2", "second"]]),
  spoken,
};

function compile(project: VideoContent, fades = DEFAULT_CONFIG.fades) {
  const screens = projectScreens(project, "ayah");
  return { screens, timeline: projectTimeline(screens, project.sources, { fades, highlightWords: true }) };
}

describe("spoken translation", () => {
  it("plays each translation after its whole ayah, then goes on", () => {
    const { screens, timeline } = compile(content);
    expect(screens.map(({ verseKey, isSpoken }) => [verseKey, Boolean(isSpoken)])).toEqual([
      ["1:1", false], ["1:1", true], ["1:2", false], ["1:2", true],
    ]);
    expect(timeline.slices).toMatchObject([
      { sourceId: "src", sourceStartMs: 5000, sourceEndMs: 10_000 },
      { sourceId: "voice:1", sourceStartMs: 0, sourceEndMs: 2000, padBeforeMs: PAUSE_MS, padAfterMs: PAUSE_MS },
      { sourceId: "src", sourceStartMs: 10_000, sourceEndMs: 15_000 - GAP_MS },
      { sourceId: "voice:2", sourceStartMs: 0, sourceEndMs: 3000 },
    ]);
    expect(timeline.durationMs).toBe(10_000 - GAP_MS + 5000 + 4 * PAUSE_MS);
  });

  it("keeps the ayah on screen without a blink while it is read", () => {
    const { screens, timeline } = compile(content);
    expect(screens[1]).toMatchObject({ continues: true, translation: "first" });
    expect(activeEntryAtSceneMs(timeline, 6000)).toBe(1);
  });

  it("holds a synced background where the recitation stopped", () => {
    const { timeline } = compile(content);
    expect(sourcePositionAtSceneMs(timeline, 6000)?.sourceId).toBe("voice:1");
    expect(recitationPositionAtSceneMs(timeline, 6000)).toMatchObject({ sourceId: "src", sourceMs: 10_000, inSilence: true });
  });

  it("reads a repeated or cut ayah once, after its last part", () => {
    const repeated = { ...segments[0], id: "again" };
    const { screens } = compile({ ...content, segments: [segments[0], repeated, segments[1]] });
    expect(screens.map(({ isSpoken }) => Boolean(isSpoken))).toEqual([false, false, true, false, true]);
  });

  it("adds a fade-out tail as silence after the last translation", () => {
    const fadeOut = { durationMs: 1000, overlapMs: 0 };
    const { timeline } = compile(content, { ...DEFAULT_CONFIG.fades, fadeOut });
    expect(timeline.slices.at(-1)).toMatchObject({ sourceEndMs: 3000, padAfterMs: PAUSE_MS + 1000 });
  });

  it("shows the recording's unused parts as before", () => {
    const cutsOf = (project: VideoContent) =>
      layoutTimeline(compile(project).timeline, segments, project.sources).cuts.map(({ startMs, endMs }) => [startMs, endMs]);
    expect(cutsOf(content)).toEqual(cutsOf({ ...content, spoken: null }));
  });

  it("leaves the timeline alone without a voice", () => {
    const { timeline } = compile({ ...content, spoken: undefined });
    expect(timeline.slices).toHaveLength(1);
  });
});

describe("voices", () => {
  it("offers only voices reading the translation on screen", () => {
    expect(voicesFor(20)).toHaveLength(1);
    expect(voicesFor(85)).toEqual([]);
    expect(voiceOf({ spokenVoiceId: "ibrahim-walk", translationId: 85 })).toBeNull();
    expect(voiceOf(DEFAULT_CONFIG)).toBeNull();
  });

  it("finds an ayah's file", () => {
    expect(recordingUrl(voicesFor(20)[0], "2:255")).toBe(
      "https://everyayah.com/data/English/Sahih_Intnl_Ibrahim_Walk_192kbps/002255.mp3",
    );
  });

  it("is off on the free plan", () => {
    const config = { ...DEFAULT_CONFIG, spokenVoiceId: "ibrahim-walk" };
    expect(configForPlan(config, "free").spokenVoiceId).toBeNull();
    expect(configForPlan(config, "pro")).toBe(config);
  });
});
