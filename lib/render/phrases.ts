// ─────────────────────────────────────────────────────────────────────────
// Phrases: the few words said between two pauses, as subtitles show them. A
// phrase can run from the end of one ayah into the next when the reciter does
// not stop between them, and words that are repeated appear again.
// Pure + unit-testable.
// ─────────────────────────────────────────────────────────────────────────

import { sliceTranslation } from "@/lib/render/translation-slice";
import type { Screen } from "@/lib/render/screens";
import type { Ayah, SpokenWord, TimelineSegment } from "@/lib/types";

/** A silence this long between two words is a stop. */
const STOP_MS = 450;
/** About as many Arabic words as fit on one line. */
const MAX_WORDS_PER_PHRASE = 6;
/** Segments this close together play as one. */
const MAX_JOIN_GAP_MS = 2500;
/** A phrase on screen for less than this would only flicker. */
const MIN_SCREEN_MS = 250;
/** How much a pause sign counts for, in silence, when choosing where to split. */
const PAUSE_SIGN_MS = 600;
/** How much a word off the middle costs, in silence, when choosing where to split. */
const OFF_CENTER_MS = 150;

interface Phrase {
  startMs: number;
  endMs: number;
  words: SpokenWord[];
}

export interface PhraseContext {
  /** Ayahs with their words, by verse key. */
  ayahs: Map<string, Ayah>;
  translations: Map<string, string> | null;
  /** Words heard in each source, for those that were transcribed. */
  spoken: Map<string, SpokenWord[]>;
}

const ayahWords = (verseKey: string, { ayahs }: PhraseContext) => ayahs.get(verseKey)?.words ?? [];

/** The segment's words when they were not transcribed: its own times, or evenly spaced ones. */
function estimatedWords(segment: TimelineSegment, context: PhraseContext): SpokenWord[] {
  const isPlayed = (startMs: number, endMs: number) => endMs > segment.startMs && startMs < segment.endMs;
  const timed = (segment.words ?? []).filter(([, startMs, endMs]) => isPlayed(startMs, endMs));
  if (timed.length > 0) {
    return timed.map(([position, startMs, endMs]) => [segment.verseKey, position, startMs, endMs]);
  }
  const words = ayahWords(segment.verseKey, context).filter(
    ({ position }) => position >= (segment.startWord ?? 1) && position <= (segment.endWord ?? Infinity),
  );
  const msPerWord = (segment.endMs - segment.startMs) / Math.max(1, words.length);
  return words.map(({ position }, i) => [
    segment.verseKey,
    position,
    segment.startMs + i * msPerWord,
    segment.startMs + (i + 1) * msPerWord,
  ]);
}

/** Halve phrases too long for one line, at the pause or pause sign nearest the middle. */
function fitToLine(words: SpokenWord[], context: PhraseContext): SpokenWord[][] {
  if (words.length <= MAX_WORDS_PER_PHRASE) return [words];
  const middle = words.length / 2;
  const costOf = (cut: number) => {
    const [verseKey, position, , endMs] = words[cut - 1];
    const mark = ayahWords(verseKey, context).find((word) => word.position === position)?.stopMark;
    const isAyahEnd = words[cut][0] !== verseKey;
    const sign = isAyahEnd ? PAUSE_SIGN_MS : mark === "la" ? -PAUSE_SIGN_MS : mark ? PAUSE_SIGN_MS : 0;
    return Math.abs(cut - middle) * OFF_CENTER_MS - sign - (words[cut][2] - endMs);
  };
  const cuts = words.map((_, i) => i).slice(2, -1);
  const best = cuts.reduce((a, b) => (costOf(b) < costOf(a) ? b : a));
  return [...fitToLine(words.slice(0, best), context), ...fitToLine(words.slice(best), context)];
}

function isSameBreath(previous: SpokenWord, next: SpokenWord): boolean {
  if (next[2] - previous[3] >= STOP_MS) return false;
  if (previous[0] === next[0]) return next[1] > previous[1];
  return next[1] <= 2;
}

/** Group words into phrases, starting a new one after a stop or when the reciter goes back. */
export function groupPhrases(words: SpokenWord[], context: PhraseContext): Phrase[] {
  const breaths: SpokenWord[][] = [];
  for (const word of words) {
    const breath = breaths.at(-1);
    if (breath && isSameBreath(breath[breath.length - 1], word)) breath.push(word);
    else breaths.push([word]);
  }
  return breaths
    .flatMap((breath) => fitToLine(breath, context))
    .map((phrase) => ({ startMs: phrase[0][2], endMs: phrase[phrase.length - 1][3], words: phrase }));
}

/** The text of a phrase. Words missed between two heard ones are included. */
function phraseText({ words }: Phrase, context: PhraseContext): Pick<Screen, "arabic" | "translation"> {
  const spans: Array<{ verseKey: string; from: number; to: number }> = [];
  for (const [verseKey, position] of words) {
    const span = spans.at(-1);
    if (span?.verseKey === verseKey) span.to = position;
    else spans.push({ verseKey, from: position, to: position });
  }
  const arabic = spans.map(({ verseKey, from, to }) =>
    ayahWords(verseKey, context)
      .filter(({ position }) => position >= from && position <= to)
      .map(({ textUthmani }) => textUthmani)
      .join(" "),
  );
  const translation = spans.map(({ verseKey, from, to }) =>
    sliceTranslation(context.translations?.get(verseKey) ?? "", ayahWords(verseKey, context), from, to),
  );
  return { arabic: arabic.join(" ۝ "), translation: translation.filter(Boolean).join(" ") || undefined };
}

function playOn(previous: TimelineSegment, next: TimelineSegment): boolean {
  const gapMs = next.startMs - previous.endMs;
  return (
    previous.sourceId === next.sourceId &&
    previous.clipId === next.clipId &&
    gapMs >= 0 &&
    gapMs <= MAX_JOIN_GAP_MS
  );
}

/** Neighbouring segments that play without a cut, so a phrase can run through them. */
function continuousRuns(segments: TimelineSegment[]): TimelineSegment[][] {
  const runs: TimelineSegment[][] = [];
  for (const segment of segments) {
    const run = runs.at(-1);
    if (run && playOn(run[run.length - 1], segment)) run.push(segment);
    else runs.push([segment]);
  }
  return runs;
}

/**
 * A run's words, in stretches a phrase may run through. What was heard counts,
 * unless the segment was given another ayah by hand. Estimated words say
 * nothing about stops, so their phrases stay inside the ayah.
 */
function wordStretches(run: TimelineSegment[], context: PhraseContext): SpokenWord[][] {
  const heard = context.spoken.get(run[0].sourceId) ?? [];
  const stretches: SpokenWord[][] = [];
  let wasHeard = false;
  for (const segment of run) {
    const during = heard.filter(([, , startMs, endMs]) => {
      const middleMs = (startMs + endMs) / 2;
      return middleMs >= segment.startMs && middleMs < segment.endMs;
    });
    const isHeard = during.some(([verseKey]) => verseKey === segment.verseKey);
    const words = isHeard ? during : estimatedWords(segment, context);
    if (isHeard && wasHeard) stretches[stretches.length - 1].push(...words);
    else stretches.push(words);
    wasHeard = isHeard;
  }
  return stretches;
}

/** Screens that show a phrase at a time. A phrase running into the next segment gets a screen in each. */
export function buildPhraseScreens(segments: TimelineSegment[], context: PhraseContext): Screen[] {
  return continuousRuns(segments).flatMap((run) => {
    const phrases = wordStretches(run, context).flatMap((words) => groupPhrases(words, context)).map((phrase) => ({
      startMs: phrase.startMs,
      endMs: phrase.endMs,
      text: phraseText(phrase, context),
    }));
    return run.flatMap((segment) => segmentScreens(segment, phrases));
  });
}

function segmentScreens(
  segment: TimelineSegment,
  phrases: Array<{ startMs: number; endMs: number; text: Pick<Screen, "arabic" | "translation"> }>,
): Screen[] {
  const firstMs = segment.startMs + MIN_SCREEN_MS;
  const underway = phrases.findLast(({ startMs, endMs }) => startMs <= firstMs && endMs > firstMs);
  const during = phrases.filter(
    ({ startMs }) => startMs > firstMs && startMs < segment.endMs - MIN_SCREEN_MS,
  );
  const shown = underway ? [underway, ...during] : during;
  const texts = shown.length > 0 ? shown : [{ startMs: segment.startMs, text: { arabic: "", translation: undefined } }];
  return texts.map(({ startMs, text }, i) => ({
    verseKey: segment.verseKey,
    number: segment.ayah,
    startMs: Math.round(i === 0 ? segment.startMs : startMs),
    endMs: Math.round(texts[i + 1]?.startMs ?? segment.endMs),
    ...text,
    surah: segment.surah,
    sourceId: segment.sourceId,
    segmentId: segment.id,
    clipId: segment.clipId,
  }));
}
