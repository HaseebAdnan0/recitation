// Where things sit on the Studio's timeline lane. The lane shows the video in
// scene time plus the parts of the recording the video leaves out ("cuts"), so
// those can be seen and brought back. Pure + unit-testable.

import type { CompiledTimeline } from "@/lib/render/audio-fades";
import type { StudioSource, TimelineSegment } from "@/lib/types";

/** Shorter cuts are too thin to see or click. */
const MIN_CUT_MS = 500;
/** A cut takes at most this share of the video's length on the lane. */
const MAX_CUT_SHARE = 0.15;

/** A part of the recording that isn't in the video. */
export interface TimelineCut {
  sourceId: string;
  /** Where it is in the recording. */
  startMs: number;
  endMs: number;
  /** The segments either side of it. */
  beforeId: string | null;
  afterId: string | null;
  /** The moment in the video where it was left out. */
  sceneMs: number;
  /** Where it is drawn on the lane. */
  laneStartMs: number;
  laneEndMs: number;
}

export interface TimelineLayout {
  durationMs: number;
  cuts: TimelineCut[];
}

type UnplacedCut = Omit<TimelineCut, "laneStartMs" | "laneEndMs">;

function findCuts(
  { slices, compiledEntries, durationMs }: CompiledTimeline,
  segments: TimelineSegment[],
  sources: Record<string, StudioSource>,
): UnplacedCut[] {
  const recited = [...slices.keys()].filter((i) => !slices[i].isSpoken);
  const first = slices[recited[0]];
  const last = slices[recited.at(-1) ?? 0];
  if (!first || !last) return [];
  // A reciter's file is a whole surah, so what's unused there was never a cut.
  const isRecording = (sourceId: string) => sources[sourceId]?.kind === "custom";
  const clipOf = new Map(segments.map((s) => [s.id, s.clipId]));
  const firstIdIn = (slice: number) => compiledEntries.find((e) => e.sliceIndex === slice)?.segmentId ?? null;
  const lastIdIn = (slice: number) => compiledEntries.findLast((e) => e.sliceIndex === slice)?.segmentId ?? null;

  const cuts: UnplacedCut[] = [];
  if (isRecording(first.sourceId)) {
    cuts.push({ sourceId: first.sourceId, startMs: 0, endMs: first.sourceStartMs, beforeId: null, afterId: firstIdIn(recited[0]), sceneMs: 0 });
  }
  for (let i = 1; i < recited.length; i++) {
    const before = slices[recited[i - 1]];
    const after = slices[recited[i]];
    const [beforeId, afterId] = [lastIdIn(recited[i - 1]), firstIdIn(recited[i])];
    const sameClip = beforeId !== null && afterId !== null && clipOf.get(beforeId) === clipOf.get(afterId);
    if (!isRecording(after.sourceId) || before.sourceId !== after.sourceId || !sameClip) continue;
    cuts.push({
      sourceId: after.sourceId,
      startMs: before.sourceEndMs,
      endMs: after.sourceStartMs,
      beforeId,
      afterId,
      sceneMs: after.sceneStartMs,
    });
  }
  if (isRecording(last.sourceId)) {
    cuts.push({
      sourceId: last.sourceId,
      startMs: last.sourceEndMs,
      endMs: sources[last.sourceId].durationMs ?? 0,
      beforeId: lastIdIn(recited[recited.length - 1]),
      afterId: null,
      sceneMs: durationMs,
    });
  }
  // After reordering, the audio between two neighbours can be playing elsewhere.
  const playsElsewhere = (cut: UnplacedCut) =>
    segments.some((s) => s.sourceId === cut.sourceId && Math.min(s.endMs, cut.endMs) - Math.max(s.startMs, cut.startMs) >= MIN_CUT_MS);
  return cuts.filter((cut) => cut.endMs - cut.startMs >= MIN_CUT_MS && !playsElsewhere(cut));
}

export function layoutTimeline(
  timeline: CompiledTimeline,
  segments: TimelineSegment[],
  sources: Record<string, StudioSource>,
): TimelineLayout {
  const maxCutMs = timeline.durationMs * MAX_CUT_SHARE;
  let cutSoFarMs = 0;
  const cuts = findCuts(timeline, segments, sources).map((cut) => {
    const widthMs = Math.min(maxCutMs, cut.endMs - cut.startMs);
    const laneStartMs = cut.sceneMs + cutSoFarMs;
    cutSoFarMs += widthMs;
    return { ...cut, laneStartMs, laneEndMs: laneStartMs + widthMs };
  });
  return { durationMs: timeline.durationMs + cutSoFarMs, cuts };
}

/** Lane position of a moment in the video. At a cut, `edge` says which side of it. */
export function sceneToLane({ cuts }: TimelineLayout, sceneMs: number, edge: "start" | "end" = "start"): number {
  return cuts.reduce((laneMs, cut) => {
    const isPast = edge === "start" ? sceneMs >= cut.sceneMs : sceneMs > cut.sceneMs;
    return isPast ? laneMs + cut.laneEndMs - cut.laneStartMs : laneMs;
  }, sceneMs);
}

/** The moment in the video at a lane position. Inside a cut, the moment it was left out. */
export function laneToScene({ cuts }: TimelineLayout, laneMs: number): number {
  return cuts.reduce((sceneMs, cut) => sceneMs - Math.max(0, Math.min(laneMs, cut.laneEndMs) - cut.laneStartMs), laneMs);
}
