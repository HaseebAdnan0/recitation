// ─────────────────────────────────────────────────────────────────────────
// Phrases: the few words said between two pauses, as subtitles show them. A
// phrase can run from the end of one ayah into the next when the reciter does
// not stop between them, and words that are repeated appear again.
// Pure + unit-testable.
// ─────────────────────────────────────────────────────────────────────────

import { sliceTranslation } from "@/lib/render/translation-slice";
import type { Screen } from "@/lib/render/screens";
import type { WordTime } from "@/lib/render/timing";
import type { Ayah, ScriptText, SpokenWord, TimelineSegment } from "@/lib/types";

/** A silence this long between two words is a stop. */
const STOP_MS = 450;
/** It takes this much to split off a short part. Held letters can be heard as shorter silences. */
const LONG_STOP_MS = 1000;
/** Fewer words than this are never split off. */
const MIN_WORDS_SPLIT_OFF = 4;
/** Fewer words than this on screen come and go too fast to read. */
const MIN_WORDS_PER_PHRASE = 5;
/** More words than this don't fit comfortably on two lines. */
const MAX_WORDS_PER_PHRASE = 9;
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

const silenceBefore = (words: SpokenWord[], index: number) => words[index][2] - words[index - 1][3];

/** Split a breath at its stops, or where it is too long at the pause sign nearest the middle. */
function splitBreath(words: SpokenWord[], context: PhraseContext): SpokenWord[][] {
  const cuts = words.map((_, i) => i).slice(MIN_WORDS_SPLIT_OFF, words.length - MIN_WORDS_SPLIT_OFF + 1);
  if (cuts.length === 0) return [words];
  const stops = cuts.filter((cut) => {
    const shorterPart = Math.min(cut, words.length - cut);
    return silenceBefore(words, cut) >= (shorterPart < MIN_WORDS_PER_PHRASE ? LONG_STOP_MS : STOP_MS);
  });
  if (stops.length === 0 && words.length <= MAX_WORDS_PER_PHRASE) return [words];

  const middle = words.length / 2;
  const costOf = (cut: number) => {
    const [verseKey, position] = words[cut - 1];
    const mark = ayahWords(verseKey, context).find((word) => word.position === position)?.stopMark;
    const isAyahEnd = words[cut][0] !== verseKey;
    const sign = isAyahEnd ? PAUSE_SIGN_MS : mark === "la" ? -PAUSE_SIGN_MS : mark ? PAUSE_SIGN_MS : 0;
    return Math.abs(cut - middle) * OFF_CENTER_MS - sign - silenceBefore(words, cut);
  };
  const best =
    stops.length > 0
      ? stops.reduce((a, b) => (silenceBefore(words, b) > silenceBefore(words, a) ? b : a))
      : cuts.reduce((a, b) => (costOf(b) < costOf(a) ? b : a));
  return [...splitBreath(words.slice(0, best), context), ...splitBreath(words.slice(best), context)];
}

const ayahNumber = (verseKey: string) => Number(verseKey.split(":")[1]);

/** Whether the reciter carried straight on: forward in an ayah, or into the next one without stopping. */
function isSameBreath(previous: SpokenWord, next: SpokenWord): boolean {
  if (previous[0] === next[0]) return next[1] > previous[1];
  return ayahNumber(next[0]) > ayahNumber(previous[0]) && next[1] <= 2 && next[2] - previous[3] < STOP_MS;
}

/** Cut a breath that says the last phrase over and then goes on, so the repeat looks like the first time. */
function splitRepeat(words: SpokenWord[], previous: SpokenWord[] | undefined): SpokenWord[][] {
  if (!previous || previous.length < MIN_WORDS_PER_PHRASE) return [words];
  const [firstKey, firstPosition] = previous[0];
  const [lastKey, lastPosition] = previous[previous.length - 1];
  const startsSame = words[0][0] === firstKey && words[0][1] === firstPosition;
  const end = words.findIndex(([verseKey, position]) => verseKey === lastKey && position === lastPosition);
  return startsSame && end > 0 && end < words.length - 1 ? [words.slice(0, end + 1), words.slice(end + 1)] : [words];
}

/** Group words into phrases, starting a new one after a stop or when the reciter goes back. */
export function groupPhrases(words: SpokenWord[], context: PhraseContext): Phrase[] {
  const breaths: SpokenWord[][] = [];
  for (const word of words) {
    const breath = breaths.at(-1);
    if (breath && isSameBreath(breath[breath.length - 1], word)) breath.push(word);
    else breaths.push([word]);
  }
  const phrases: SpokenWord[][] = [];
  for (const breath of breaths) {
    for (const part of splitRepeat(breath, phrases.at(-1))) phrases.push(...splitBreath(part, context));
  }
  return phrases.map((phrase) => ({ startMs: phrase[0][2], endMs: phrase[phrase.length - 1][3], words: phrase }));
}

/** Some of an ayah's words, by position. */
interface Span {
  verseKey: string;
  from: number;
  to: number;
}

type PhraseText = Pick<Screen, "arabic" | "arabicWords" | "scriptWords" | "wordTimes" | "translation">;

/** The words to show for a phrase. A very short one is shown with the words around it. */
function spansToShow({ words }: Phrase, previous: Span[], context: PhraseContext): Span[] {
  const spans: Span[] = [];
  for (const [verseKey, position] of words) {
    const span = spans.at(-1);
    if (span?.verseKey === verseKey) span.to = Math.max(span.to, position);
    else spans.push({ verseKey, from: position, to: position });
  }
  const [{ verseKey, from, to }] = spans;
  if (spans.length > 1 || to - from + 1 >= MIN_WORDS_PER_PHRASE) return spans;

  const isRepeat = previous.length === 1 && previous[0].verseKey === verseKey && previous[0].from <= from && previous[0].to >= to;
  if (isRepeat) return previous;
  const lastPosition = ayahWords(verseKey, context).at(-1)?.position ?? to;
  const wideTo = Math.max(to, Math.min(lastPosition, from + MIN_WORDS_PER_PHRASE - 1));
  return [{ verseKey, from: Math.max(1, Math.min(from, wideTo - MIN_WORDS_PER_PHRASE + 1)), to: wideTo }];
}

const ayahEndMark = (verseKey: string) => `\u06dd${ayahNumber(verseKey).toLocaleString("ar-EG", { useGrouping: false })}`;

interface ShownWord {
  /** Verse key and position, or empty for an end sign. */
  key: string;
  text: string;
  script?: ScriptText;
}

/** The text of a phrase. Words missed between two heard ones are included. */
function phraseText({ words }: Phrase, spans: Span[], context: PhraseContext, isTimed: boolean): PhraseText {
  const shown = spans.flatMap(({ verseKey, from, to }, i) => {
    const inSpan = ayahWords(verseKey, context).filter(({ position }) => position >= from && position <= to);
    const texts: ShownWord[] = inSpan.map(({ position, textUthmani, script }) => ({
      key: `${verseKey}/${position}`,
      text: textUthmani,
      script,
    }));
    const end = { key: "", text: ayahEndMark(verseKey), script: context.ayahs.get(verseKey)?.end };
    return i < spans.length - 1 ? [...texts, end] : texts;
  });
  const last = spans[spans.length - 1];
  const endsAyah = last.to === ayahWords(last.verseKey, context).at(-1)?.position;
  const closingEnd = endsAyah ? context.ayahs.get(last.verseKey)?.end : undefined;
  const translation = spans.map(({ verseKey, from, to }) =>
    sliceTranslation(context.translations?.get(verseKey) ?? "", ayahWords(verseKey, context), from, to),
  );
  const arabicWords = shown.map(({ text }) => text);
  return {
    arabic: arabicWords.join(" "),
    arabicWords,
    scriptWords: [...shown.map(({ script }) => script), ...(closingEnd ? [closingEnd] : [])],
    wordTimes: isTimed
      ? words.flatMap(([verseKey, position, startMs]): WordTime[] => {
          const index = shown.findIndex(({ key }) => key === `${verseKey}/${position}`);
          return index >= 0 ? [[index, startMs]] : [];
        })
      : undefined,
    translation: translation.filter(Boolean).join(" ") || undefined,
  };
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

/** The words heard during a segment, unless it was given another ayah by hand. */
function heardDuring(segment: TimelineSegment, { spoken }: Pick<PhraseContext, "spoken">): SpokenWord[] {
  const during = (spoken.get(segment.sourceId) ?? []).filter(([, , startMs, endMs]) => {
    const middleMs = (startMs + endMs) / 2;
    return middleMs >= segment.startMs && middleMs < segment.endMs;
  });
  return during.some(([verseKey]) => verseKey === segment.verseKey) ? during : [];
}

/** When each word of a segment's own ayah is said, by position, where that is known. */
export function heardWords(
  segment: TimelineSegment,
  context: Pick<PhraseContext, "spoken">,
): Array<[position: number, startMs: number]> {
  const heard = heardDuring(segment, context);
  if (heard.length === 0) return (segment.words ?? []).map(([position, startMs]) => [position, startMs]);
  return heard.filter(([verseKey]) => verseKey === segment.verseKey).map(([, position, startMs]) => [position, startMs]);
}

interface Stretch {
  words: SpokenWord[];
  isHeard: boolean;
  /** Whether the words' times are real, not evenly spaced guesses. */
  isTimed: boolean;
}

/**
 * A run's words, in stretches a phrase may run through. Estimated words say
 * nothing about stops, so their phrases stay inside the ayah.
 */
function wordStretches(run: TimelineSegment[], context: PhraseContext): Stretch[] {
  const stretches: Stretch[] = [];
  for (const segment of run) {
    const heard = heardDuring(segment, context);
    const last = stretches.at(-1);
    if (heard.length === 0) {
      stretches.push({ words: estimatedWords(segment, context), isHeard: false, isTimed: Boolean(segment.words?.length) });
    } else if (last?.isHeard) last.words.push(...heard);
    else stretches.push({ words: heard, isHeard: true, isTimed: true });
  }
  return stretches;
}

type PhraseOnScreen = Omit<Phrase, "words"> & { text: PhraseText };

function stretchPhrases({ words, isTimed }: Stretch, context: PhraseContext): PhraseOnScreen[] {
  let spans: Span[] = [];
  return groupPhrases(words, context).map((phrase) => {
    spans = spansToShow(phrase, spans, context);
    return { startMs: phrase.startMs, endMs: phrase.endMs, text: phraseText(phrase, spans, context, isTimed) };
  });
}

/** Screens that show a phrase at a time. A phrase running into the next segment gets a screen in each. */
export function buildPhraseScreens(segments: TimelineSegment[], context: PhraseContext): Screen[] {
  return continuousRuns(segments).flatMap((run) => {
    const phrases = wordStretches(run, context).flatMap((stretch) => stretchPhrases(stretch, context));
    const screens = run.map((segment) => segmentScreens(segment, phrases));
    return screens.flatMap((own, i) => {
      const [first, ...rest] = own;
      const before = screens[i - 1]?.at(-1);
      // Screens of one phrase share its word list.
      return [{ ...first, continues: Boolean(first.arabicWords) && before?.arabicWords === first.arabicWords }, ...rest];
    });
  });
}

function segmentScreens(segment: TimelineSegment, phrases: PhraseOnScreen[]): Screen[] {
  const firstMs = segment.startMs + MIN_SCREEN_MS;
  const underway = phrases.findLast(({ startMs, endMs }) => startMs <= firstMs && endMs > firstMs);
  const during = phrases.filter(
    ({ startMs }) => startMs > firstMs && startMs < segment.endMs - MIN_SCREEN_MS,
  );
  const shown: Array<{ startMs: number; text: PhraseText }> = underway ? [underway, ...during] : during;
  const texts = shown.length > 0 ? shown : [{ startMs: segment.startMs, text: { arabic: "" } }];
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
