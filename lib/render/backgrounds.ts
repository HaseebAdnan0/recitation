import type { CompiledTimeline } from "@/lib/render/audio-fades";
import type { BackgroundAsset, TimelineSegment } from "@/lib/types";

/** A stretch of the video with one background. */
export interface BackgroundRun {
  background: BackgroundAsset | null;
  startMs: number;
  endMs: number;
}

/** The background of each screen: its ayah's own, or else the video's. */
export function screenBackgrounds(
  timeline: CompiledTimeline,
  segments: TimelineSegment[],
  main: BackgroundAsset | null,
): Array<BackgroundAsset | null> {
  const byId = new Map(segments.map((segment) => [segment.id, segment.background]));
  return timeline.compiledEntries.map(({ segmentId }) => byId.get(segmentId) ?? main);
}

/** Join neighbouring screens that share a background. The runs cover the whole video. */
export function backgroundRuns(
  timeline: CompiledTimeline,
  backgrounds: Array<BackgroundAsset | null>,
): BackgroundRun[] {
  const runs: BackgroundRun[] = [];
  timeline.compiledEntries.forEach(({ sceneStartMs }, i) => {
    const background = backgrounds[i] ?? null;
    const last = runs.at(-1);
    if (last && last.background?.url === background?.url) return;
    if (last) last.endMs = sceneStartMs;
    runs.push({ background, startMs: last ? sceneStartMs : 0, endMs: timeline.durationMs });
  });
  return runs;
}
