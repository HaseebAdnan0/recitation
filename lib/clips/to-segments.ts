// ─────────────────────────────────────────────────────────────────────────
// Helpers to build editable TimelineSegments from detected/reciter timings
// or from suggested Clips — always keeping timestamps in the full original
// recording's coordinate space (never cutting/discarding the source audio).
// ─────────────────────────────────────────────────────────────────────────

import type { PassageRange, TimelineSegment, VerseTiming } from "@/lib/types";
import type { Clip } from "@/lib/clips/score";
import { parseVerseKey } from "@/lib/quran/segments";

let idCounter = 0;

export function nextSegmentId(prefix = "seg"): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

/** Convert chronological VerseTimings into editable TimelineSegments. */
export function timingsToSegments(
  timings: VerseTiming[],
  sourceId: string,
  options?: {
    clipId?: string;
    startWord?: number | null;
    endWord?: number | null;
  },
): TimelineSegment[] {
  const lastIndex = timings.length - 1;
  return timings.map((t, index) => {
    const ref = parseVerseKey(t.verseKey);
    return {
      id: nextSegmentId("seg"),
      sourceId,
      verseKey: t.verseKey,
      surah: ref.surah,
      ayah: t.number || ref.ayah,
      startMs: Math.max(0, Math.round(t.startMs)),
      endMs: Math.max(Math.round(t.startMs) + 1, Math.round(t.endMs)),
      startWord: index === 0 ? (options?.startWord ?? null) : null,
      endWord: index === lastIndex ? (options?.endWord ?? null) : null,
      words: t.words,
      clipId: options?.clipId,
    };
  });
}

/**
 * Convert a suggested Clip into TimelineSegments whose timestamps remain
 * absolute in the original recording (so edges can be extended later in Studio).
 */
export function clipToSegments(
  clip: Clip,
  passageVerses: VerseTiming[],
  sourceId: string,
  clipId = nextSegmentId("clip"),
): TimelineSegment[] {
  const clamp = (ms: number) => Math.min(clip.endMs, Math.max(clip.startMs, ms));
  const inside = passageVerses
    .filter((v) => v.endMs > clip.startMs && v.startMs < clip.endMs)
    .sort((a, b) => a.startMs - b.startMs);

  const { fromAyah, toAyah, startWord, endWord }: PassageRange = clip.passage;
  return inside.map((timing, index): TimelineSegment => {
    const isFirst = index === 0;
    const isLast = index === inside.length - 1;
    const ref = parseVerseKey(timing.verseKey);
    const ayahNum = timing.number || ref.ayah;
    const segStart = isFirst ? clip.startMs : clamp(timing.startMs);
    const segEnd = Math.max(segStart + 1, isLast ? clip.endMs : clamp(timing.endMs));
    return {
      id: nextSegmentId("seg"),
      sourceId,
      verseKey: timing.verseKey,
      surah: ref.surah || clip.surah,
      ayah: ayahNum,
      startMs: Math.round(segStart),
      endMs: Math.round(segEnd),
      startWord: isFirst && ayahNum === fromAyah ? (startWord ?? null) : null,
      endWord: isLast && ayahNum === toAyah ? (endWord ?? null) : null,
      words: timing.words,
      clipId,
    };
  });
}
