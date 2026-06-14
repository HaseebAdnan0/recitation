import type { VerseTiming } from "@/lib/types";

export interface TimelineEntry {
  index: number;
  verseKey: string;
  number: number;
  /** Absolute start within the audio file (ms). */
  startMs: number;
  /** Absolute end within the audio file (ms). */
  endMs: number;
}

export interface Timeline {
  entries: TimelineEntry[];
  /** Audio offset where playback should begin (first verse start). */
  audioStartMs: number;
  /** Audio offset where playback should end (last verse end). */
  audioEndMs: number;
  /** Total playable duration (audioEndMs - audioStartMs). */
  durationMs: number;
}

/**
 * Build a timeline from per-ayah timings. Verses are sorted by start; the
 * timeline spans from the first verse's start to the last verse's end. Times
 * are kept absolute (relative to the audio file), while `durationMs` is the
 * length of the selected span.
 */
export function buildTimeline(verses: VerseTiming[]): Timeline {
  const sorted = [...verses].sort((a, b) => a.startMs - b.startMs);
  const entries: TimelineEntry[] = sorted.map((v, index) => ({
    index,
    verseKey: v.verseKey,
    number: v.number,
    startMs: v.startMs,
    endMs: v.endMs,
  }));
  const audioStartMs = entries.length ? entries[0].startMs : 0;
  const audioEndMs = entries.length ? entries[entries.length - 1].endMs : 0;
  return {
    entries,
    audioStartMs,
    audioEndMs,
    durationMs: Math.max(0, audioEndMs - audioStartMs),
  };
}

/**
 * Active verse index for a given absolute audio time (ms). Returns the verse
 * whose [startMs, endMs) contains the time; clamps to the nearest verse when
 * the time falls in a gap or outside the span.
 */
export function activeIndexAt(timeline: Timeline, audioMs: number): number {
  const { entries } = timeline;
  if (entries.length === 0) return 0;
  if (audioMs <= entries[0].startMs) return 0;
  const last = entries.length - 1;
  if (audioMs >= entries[last].endMs) return last;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (audioMs >= e.startMs && audioMs < e.endMs) return i;
    // In a silence gap before verse i: keep showing the previous verse.
    if (audioMs < e.startMs) return Math.max(0, i - 1);
  }
  return last;
}

/** Convert a scene time (0..durationMs) to absolute audio time. */
export function sceneToAudioMs(timeline: Timeline, sceneMs: number): number {
  return timeline.audioStartMs + sceneMs;
}
