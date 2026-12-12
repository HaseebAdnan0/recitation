// ─────────────────────────────────────────────────────────────────────────
// Screens: what is on screen, and when. Usually one ayah per screen, but a
// long ayah (2:282 fills a whole mushaf page) is split into several screens,
// each shown while its own words are recited. Pure + unit-testable.
//
// Split points prefer a pause sign near the ideal even split, so every screen
// ends on a natural phrase. Screen times come from the per-word segments, or
// are interpolated by word count when the audio has none. The translation is
// split into the same number of parts at the clause break nearest each
// proportional position; it is an approximation, since translations do not
// follow Arabic word order.
// ─────────────────────────────────────────────────────────────────────────

import type { WordTime } from "@/lib/render/timing";
import type { AyahWord, ScriptText, VerseTiming, WaqfMark } from "@/lib/types";

/** Ayahs longer than this are split across screens. */
export const MAX_WORDS_PER_SCREEN = 24;
/** Aim for screens about this long when splitting. */
const TARGET_WORDS_PER_SCREEN = 16;
/** How far from the ideal split point to look for a pause sign. */
const SPLIT_SEARCH_RADIUS = 5;

export interface Screen {
  verseKey: string;
  number: number;
  startMs: number;
  endMs: number;
  arabic: string;
  /** The same Arabic a word at a time, where words are known. */
  arabicWords?: string[];
  /** Those words in every script, then the ayah's end sign when the screen ends the ayah. */
  scriptWords?: Array<ScriptText | undefined>;
  /** When those words are said, in the source's time. */
  wordTimes?: WordTime[];
  /** Shows the same words as the screen before. */
  continues?: boolean;
  /** Shown while a voice reads the translation, not during the recitation. */
  isSpoken?: boolean;
  translation?: string;
  /** Optional segment metadata carried through for multi-clip timelines. */
  surah?: number;
  sourceId?: string;
  segmentId?: string;
  clipId?: string;
}

interface ScreenSource {
  timing: VerseTiming;
  /** The ayah's words, or undefined when only whole-ayah text is known. */
  words?: AyahWord[];
  /** The ayah's end sign. */
  end?: ScriptText;
  arabic: string;
  translation?: string;
  /** Words heard, in the order they were said, by position in the ayah. */
  heard?: Array<[position: number, startMs: number]>;
  /** Word range actually recited (trimmed passages). */
  fromWord?: number | null;
  toWord?: number | null;
  surah?: number;
  sourceId?: string;
  segmentId?: string;
  clipId?: string;
}

/** Stops that make a good place to change screens; لا never does. */
const GOOD_SPLIT: ReadonlySet<WaqfMark> = new Set(["lazim", "mutlaq", "qili", "jaiz", "sila", "muanaqa"]);

/**
 * Indexes (into `words`) after which to change screens. Each sits at a pause
 * sign within reach of the ideal even split, or at the ideal point itself.
 */
export function splitPoints(words: AyahWord[]): number[] {
  if (words.length <= MAX_WORDS_PER_SCREEN) return [];
  const parts = Math.ceil(words.length / TARGET_WORDS_PER_SCREEN);
  const points: number[] = [];
  let previous = -1;
  for (let k = 1; k < parts; k++) {
    const ideal = Math.round((words.length * k) / parts) - 1;
    const nearest = (accept: (i: number) => boolean) => {
      for (let offset = 0; offset <= SPLIT_SEARCH_RADIUS; offset++) {
        const hit = [ideal - offset, ideal + offset].find(
          (i) => i > previous && i < words.length - 1 && accept(i),
        );
        if (hit !== undefined) return hit;
      }
      return undefined;
    };
    const best =
      nearest((i) => GOOD_SPLIT.has(words[i].stopMark!)) ??
      nearest((i) => words[i].stopMark !== "la") ??
      ideal;
    if (best > previous && best < words.length - 1) {
      points.push(best);
      previous = best;
    }
  }
  return points;
}

/** Split text into `parts` pieces at clause breaks near proportional positions. */
export function splitTranslation(text: string, parts: number): string[] {
  if (parts <= 1) return [text];
  const breaks: number[] = [];
  const pattern = /[.;:,!?](?=\s)|\s[—–-]\s/g;
  for (let m = pattern.exec(text); m; m = pattern.exec(text)) breaks.push(m.index + m[0].length);

  const cuts: number[] = [];
  for (let k = 1; k < parts; k++) {
    const ideal = (text.length * k) / parts;
    const floor = cuts.at(-1) ?? 0;
    const nearestBreak = breaks
      .filter((b) => b > floor)
      .sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal))[0];
    const fallback = text.indexOf(" ", Math.round(ideal));
    const cut = nearestBreak ?? (fallback > floor ? fallback : Math.round(ideal));
    if (cut > floor && cut < text.length) cuts.push(cut);
  }
  const bounds = [0, ...cuts, text.length];
  return bounds.slice(0, -1).map((start, i) => text.slice(start, bounds[i + 1]).trim());
}

/** Start/end of a run of words, from segments or interpolated by word index. */
function wordSpanMs(
  timing: VerseTiming,
  all: AyahWord[],
  first: number,
  last: number,
): { startMs: number; endMs: number } {
  const segment = (position: number) => timing.words?.find(([p]) => p === position);
  const startSeg = segment(all[first].position);
  const endSeg = segment(all[last].position);
  if (startSeg && endSeg) return { startMs: startSeg[1], endMs: endSeg[2] };
  const span = timing.endMs - timing.startMs;
  return {
    startMs: timing.startMs + (span * first) / all.length,
    endMs: timing.startMs + (span * (last + 1)) / all.length,
  };
}

function screensForAyah(source: ScreenSource): Screen[] {
  const { timing } = source;
  const meta = {
    ...(source.surah !== undefined ? { surah: source.surah } : {}),
    ...(source.sourceId !== undefined ? { sourceId: source.sourceId } : {}),
    ...(source.segmentId !== undefined ? { segmentId: source.segmentId } : {}),
    ...(source.clipId !== undefined ? { clipId: source.clipId } : {}),
  };
  const whole: Screen = {
    verseKey: timing.verseKey,
    number: timing.number,
    startMs: timing.startMs,
    endMs: timing.endMs,
    arabic: source.arabic,
    translation: source.translation,
    ...meta,
  };
  if (!source.words?.length) return [whole];

  const recited = source.words.filter(
    (w) => w.position >= (source.fromWord ?? 1) && w.position <= (source.toWord ?? Infinity),
  );
  const lastPosition = source.words.at(-1)?.position;
  const wordsShown = (words: AyahWord[], startMs: number, endMs: number) => ({
    arabicWords: words.map(({ textUthmani }) => textUthmani),
    scriptWords: [
      ...words.map(({ script }) => script),
      ...(source.end && words.at(-1)?.position === lastPosition ? [source.end] : []),
    ],
    wordTimes: source.heard?.flatMap(([position, ms]): WordTime[] => {
      const index = words.findIndex((word) => word.position === position);
      return index >= 0 && ms >= startMs && ms < endMs ? [[index, ms]] : [];
    }),
  });
  const points = splitPoints(recited);
  if (points.length === 0) return [{ ...whole, ...wordsShown(recited, timing.startMs, timing.endMs) }];

  const translations = source.translation
    ? splitTranslation(source.translation, points.length + 1)
    : [];
  const bounds = [-1, ...points, recited.length - 1];
  const screens = bounds.slice(0, -1).map((after, i) => {
    const first = after + 1;
    const last = bounds[i + 1];
    const span = wordSpanMs(timing, recited, first, last);
    return {
      verseKey: timing.verseKey,
      number: timing.number,
      startMs: span.startMs,
      endMs: span.endMs,
      arabic: recited
        .slice(first, last + 1)
        .map((w) => w.textUthmani)
        .join(" "),
      translation: translations[i],
      ...meta,
    };
  });
  // Screens tile the ayah's span with no gaps, so nothing flickers between them.
  screens[0].startMs = timing.startMs;
  screens[screens.length - 1].endMs = timing.endMs;
  for (let i = 1; i < screens.length; i++) screens[i].startMs = screens[i - 1].endMs;
  return screens.map((s, i) => ({
    ...s,
    ...wordsShown(recited.slice(bounds[i] + 1, bounds[i + 1] + 1), s.startMs, s.endMs),
    startMs: Math.round(s.startMs),
    endMs: Math.round(s.endMs),
  }));
}

/**
 * All screens for a passage. By default sorts by `startMs`; pass
 * `preserveOrder: true` for editable/multi-clip timelines where the user
 * controls segment ordering explicitly.
 */
export function buildScreens(
  sources: ScreenSource[],
  options?: { preserveOrder?: boolean },
): Screen[] {
  const ordered = options?.preserveOrder
    ? sources
    : [...sources].sort((a, b) => a.timing.startMs - b.timing.startMs);
  return ordered.flatMap(screensForAyah);
}
