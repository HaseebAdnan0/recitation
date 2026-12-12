// ─────────────────────────────────────────────────────────────────────────
// Shorts from a project that is already timed. They are runs of its own
// segments, so every time stays exactly as the user set it.
// Pure + unit-testable.
// ─────────────────────────────────────────────────────────────────────────

import type { FeatureTrack } from "@/lib/clips/features";
import { wholeAyahs } from "@/lib/clips/salah";
import { findClips, type ClipLength } from "@/lib/clips/score";
import type { AyahStops } from "@/lib/quran/waqf";
import { canJoinContinuously } from "@/lib/render/audio-fades";
import type { TimelineSegment, VerseTiming } from "@/lib/types";

export const MAX_SHORTS = 12;

export interface Short {
  segments: TimelineSegment[];
  durationMs: number;
  /** 0..1, against the others from the same recording. */
  score: number;
}

function playsOn(previous: TimelineSegment, next: TimelineSegment): boolean {
  const isRepeatOrNext = next.ayah === previous.ayah || next.ayah === previous.ayah + 1;
  const asScreen = (segment: TimelineSegment) => ({ ...segment, number: segment.ayah, segmentId: segment.id });
  return isRepeatOrNext && next.surah === previous.surah && canJoinContinuously(asScreen(previous), asScreen(next));
}

/** The timeline parted wherever its audio jumps. */
export function timelineStretches(segments: TimelineSegment[]): TimelineSegment[][] {
  const stretches: TimelineSegment[][] = [];
  for (const segment of segments) {
    const previous = stretches.at(-1)?.at(-1);
    if (previous && playsOn(previous, segment)) stretches[stretches.length - 1].push(segment);
    else stretches.push([segment]);
  }
  return stretches;
}

/** The time each ayah takes, with one split or said again counted once. */
function ayahTimes(stretch: TimelineSegment[]): VerseTiming[] {
  const verses: VerseTiming[] = [];
  for (const { verseKey, ayah, startMs, endMs } of stretch) {
    const previous = verses.at(-1);
    if (previous?.verseKey === verseKey) previous.endMs = endMs;
    else verses.push({ verseKey, number: ayah, startMs, endMs });
  }
  return verses;
}

/** The strongest parts of a timeline that start and end at ayah ends, best first. */
export function findShorts({
  segments,
  stops,
  tracks,
  length,
}: {
  segments: TimelineSegment[];
  /** Each surah's ayahs with their pause signs. */
  stops: ReadonlyMap<number, AyahStops[]>;
  /** Each recording's sound, by source. */
  tracks: ReadonlyMap<string, FeatureTrack>;
  length: ClipLength;
}): Short[] {
  const stretches = timelineStretches(segments);
  const shorts = [...tracks].flatMap(([sourceId, track]) => {
    const fromSource = stretches.filter(([first]) => first.sourceId === sourceId);
    const passages = fromSource.map((stretch) =>
      wholeAyahs({ surah: stretch[0].surah, verses: ayahTimes(stretch) }, stops.get(stretch[0].surah) ?? []),
    );
    return findClips({ passages, track, length, count: MAX_SHORTS }).map(({ source, startMs, endMs, score }) => ({
      segments: fromSource[source].filter((segment) => segment.startMs >= startMs && segment.endMs <= endMs),
      durationMs: endMs - startMs,
      score,
    }));
  });
  return shorts.sort((a, b) => b.score - a.score).slice(0, MAX_SHORTS);
}
