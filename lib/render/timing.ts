import type { VerseTiming } from "@/lib/types";

export interface TimelineEntry {
  index: number;
  verseKey: string;
  number: number;
  /** Absolute start within the audio file (ms). */
  startMs: number;
  /** Absolute end within the audio file (ms). */
  endMs: number;
  /** Shows the same words as the entry before, so the text must not blink. */
  continues?: boolean;
  /** When each word of the Arabic on screen is said, in order: its index and time. */
  wordTimes?: WordTime[];
}

export type WordTime = [index: number, startMs: number];

export interface Timeline {
  entries: TimelineEntry[];
  /** Audio offset where playback should begin (first verse start). */
  audioStartMs: number;
  /** Audio offset where playback should end (last verse end). */
  audioEndMs: number;
  /** Total playable duration (audioEndMs - audioStartMs). */
  durationMs: number;
  /** How long the end screen stays after the recitation. */
  endScreenMs?: number;
}

export const END_SCREEN_MS = 3000;

/** How long the whole video is. */
export function videoDurationMs({ durationMs, endScreenMs = 0 }: Timeline): number {
  return Math.max(1, durationMs + endScreenMs);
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

function segmentFor(timing: VerseTiming, word: number) {
  return timing.words?.find(([position]) => position === word);
}

/**
 * Shorten the passage's first and last ayah to the trimmed words, using the
 * per-word segments. An edge ayah without segments for that word stays whole,
 * and the result never extends outside the ayah's own span.
 */
export function trimTimings(
  timings: VerseTiming[],
  trim: { startWord?: number | null; endWord?: number | null },
): VerseTiming[] {
  if (timings.length === 0) return timings;
  const sorted = [...timings].sort((a, b) => a.number - b.number);
  const lastIndex = sorted.length - 1;
  return sorted.map((timing, index) => {
    let { startMs, endMs } = timing;
    if (index === 0 && trim.startWord && trim.startWord > 1) {
      const segment = segmentFor(timing, trim.startWord);
      if (segment) startMs = Math.min(Math.max(segment[1], timing.startMs), timing.endMs);
    }
    if (index === lastIndex && trim.endWord) {
      const segment = segmentFor(timing, trim.endWord);
      if (segment) endMs = Math.max(Math.min(segment[2], timing.endMs), startMs + 1);
    }
    return { ...timing, startMs, endMs };
  });
}

/** True when every trimmed edge has a word segment to cut at. */
export function canTrim(
  timings: VerseTiming[],
  trim: { startWord?: number | null; endWord?: number | null },
): boolean {
  if (timings.length === 0) return false;
  const sorted = [...timings].sort((a, b) => a.number - b.number);
  const startOk = !trim.startWord || trim.startWord <= 1 || !!segmentFor(sorted[0], trim.startWord);
  const endOk = !trim.endWord || !!segmentFor(sorted[sorted.length - 1], trim.endWord);
  return startOk && endOk;
}

/** Move timings earlier by `offsetMs` (e.g. into a cut-out clip), never below 0. */
export function offsetTimings(timings: VerseTiming[], offsetMs: number): VerseTiming[] {
  const shift = (ms: number) => Math.max(0, ms - offsetMs);
  return timings.map((timing) => ({
    ...timing,
    startMs: shift(timing.startMs),
    endMs: shift(timing.endMs),
    words: timing.words?.map(([position, from, to]) => [position, shift(from), shift(to)]),
  }));
}

/**
 * Timings for a clip cut from a longer recording, relative to the clip's start.
 * The first ayah begins and the last ends exactly at the clip's edges, so edges
 * adjusted by hand are honoured; ayahs left wholly outside are dropped.
 */
export function clipTimings(
  timings: VerseTiming[],
  span: { startMs: number; endMs: number },
  trim: { startWord?: number; endWord?: number },
): VerseTiming[] {
  const clamp = (ms: number) => Math.min(span.endMs, Math.max(span.startMs, ms));
  const inside = [...timings]
    .sort((a, b) => a.number - b.number)
    .filter((t) => t.endMs > span.startMs && t.startMs < span.endMs);
  const fitted = inside.map((timing, index): VerseTiming => {
    const isFirst = index === 0;
    const isLast = index === inside.length - 1;
    const firstWord = trim.startWord ?? 1;
    const lastWord = trim.endWord ?? timing.words?.at(-1)?.[0];
    return {
      ...timing,
      startMs: isFirst ? span.startMs : clamp(timing.startMs),
      endMs: isLast ? span.endMs : clamp(timing.endMs),
      words: timing.words?.map(([position, from, to]) => [
        position,
        isFirst && position === firstWord ? span.startMs : clamp(from),
        isLast && position === lastWord ? span.endMs : clamp(to),
      ]),
    };
  });
  return offsetTimings(fitted, span.startMs);
}
