// ─────────────────────────────────────────────────────────────────────────
// Passage detection: given ASR words from an unlabelled recitation, find what
// is being recited, in order. A taraweeh-style recording can move through
// several surahs (and repeat Al-Fatihah each rakah), so the result is a list
// of runs, each one surah and ayah span. Pure + unit-testable.
//
// Every run of N consecutive normalised Qur'an words is indexed. Each ASR
// N-gram that hits the index points at the ayahs it appears in; phrases that
// repeat across surahs are ignored for deciding where the reciter is. The
// recording switches to a new run when several phrases in a row agree on a
// different surah. Each run's ayah span is its densest run of matched ayahs,
// so a stray hit far away cannot stretch it.
//
// Long runs are cut into chunks at ayah ends, located through phrases that
// occur only once ("anchors"), so word alignment never builds a matrix the
// size of an hour of speech.
// ─────────────────────────────────────────────────────────────────────────

import type { AlignmentWord } from "@/lib/types";
import { tokenizeArabic } from "@/lib/utils";

export interface VerseText {
  verseKey: string;
  arabic: string;
}

export const NGRAM = 3;
/** Phrases found more often than this are too common to locate anything. */
const MAX_HITS_PER_NGRAM = 12;
/** Matched ayahs further apart than this start a separate run. */
const MAX_AYAH_GAP = 3;
/** Rewinding at least this many ayahs in the same surah splits into a new run. */
const REWIND_SPLIT_AYAHS = 4;
/** Consecutive phrases agreeing on an earlier ayah before splitting a rewind. */
const REWIND_AGREEMENT = 2;
/** Of the next this-many located phrases... */
const SWITCH_WINDOW = 4;
/** ...at least this many must agree before the recording switches surah. */
const SWITCH_AGREEMENT = 3;
/** Runs with fewer located phrases than this are noise. */
const MIN_RUN_PHRASES = 4;
/** ASR words kept either side of a run, for edge words the index missed. */
const RUN_MARGIN_WORDS = 8;
/** A run's opening words this far ahead of the rest were mistimed by the ASR. */
const DETACHED_PAUSE_MS = 4000;
/** How many opening words to check, and how long each is taken to last. */
const OPENING_WORDS = 2;
const OPENING_WORD_MS = 400;

interface Location {
  surah: number;
  ayah: number;
}

export type PassageIndex = Map<string, Location[]>;

/** A phrase whose position is known exactly: ASR word `word` is in these ayahs. */
export interface Anchor {
  word: number;
  minAyah: number;
  maxAyah: number;
}

export interface RecitedRun {
  surah: number;
  fromAyah: number;
  toAyah: number;
  /** First and last ASR word index (inclusive) belonging to this run. */
  wordStart: number;
  wordEnd: number;
  /** First ASR word known for certain to be in this run. */
  openingWord: number;
  anchors: Anchor[];
}

export interface RunChunk {
  fromAyah: number;
  toAyah: number;
  wordStart: number;
  wordEnd: number;
}

/** Index every N-gram of the Qur'an. N-grams may span an ayah boundary. */
export function buildPassageIndex(verses: VerseText[]): PassageIndex {
  const index: PassageIndex = new Map();
  let carry: Array<{ token: string; location: Location }> = [];
  let currentSurah = 0;

  for (const verse of verses) {
    const [surah, ayah] = verse.verseKey.split(":").map(Number);
    if (surah !== currentSurah) {
      carry = [];
      currentSurah = surah;
    }
    const location = { surah, ayah };
    // Prefix the previous ayah's last words so cross-ayah phrases are indexed.
    const stream = [...carry, ...tokenizeArabic(verse.arabic).map((token) => ({ token, location }))];
    for (let i = 0; i + NGRAM <= stream.length; i++) {
      const window = stream.slice(i, i + NGRAM);
      const key = window.map((w) => w.token).join(" ");
      // A phrase spanning two ayahs locates both, so short ayahs at the edges
      // of a recitation (e.g. 78:1, two words) are still found.
      const hits = index.get(key) ?? [];
      for (const { location: at } of window) {
        if (!hits.some((h) => h.surah === at.surah && h.ayah === at.ayah)) hits.push(at);
      }
      index.set(key, hits);
    }
    carry = stream.slice(-(NGRAM - 1));
  }
  return index;
}

/** The run of hit ayahs (gaps of at most MAX_AYAH_GAP) holding the most hits. */
function densestRun(ayahs: number[]): { from: number; to: number } {
  const counts = new Map<number, number>();
  for (const ayah of ayahs) counts.set(ayah, (counts.get(ayah) ?? 0) + 1);
  const distinct = [...counts.keys()].sort((a, b) => a - b);

  let best = { from: distinct[0], to: distinct[0], hits: 0 };
  let run = { from: distinct[0], to: distinct[0], hits: 0 };
  for (const ayah of distinct) {
    if (ayah - run.to > MAX_AYAH_GAP) run = { from: ayah, to: ayah, hits: 0 };
    run.to = ayah;
    run.hits += counts.get(ayah)!;
    if (run.hits > best.hits) best = { ...run };
  }
  return { from: best.from, to: best.to };
}

interface LocatedPhrase {
  /** ASR word index the phrase starts at, and the one it ends at. */
  word: number;
  lastWord: number;
  surah: number;
  ayahs: number[];
}

/** An ASR phrase found in more than one surah: it can't say where the reciter is. */
interface SharedPhrase {
  word: number;
  hits: Location[];
}

/**
 * Every ASR phrase that points into exactly one surah, in recording order, plus
 * the phrases shared between surahs.
 */
function locatePhrases(
  asrTexts: string[],
  index: PassageIndex,
): { located: LocatedPhrase[]; shared: SharedPhrase[] } {
  const tokens = asrTexts.flatMap((text, word) => tokenizeArabic(text).map((token) => ({ token, word })));
  const located: LocatedPhrase[] = [];
  const shared: SharedPhrase[] = [];
  for (let i = 0; i + NGRAM <= tokens.length; i++) {
    const window = tokens.slice(i, i + NGRAM);
    const hits = index.get(window.map((t) => t.token).join(" "));
    if (!hits || hits.length > MAX_HITS_PER_NGRAM) continue;
    const surahs = new Set(hits.map((h) => h.surah));
    if (surahs.size !== 1) {
      shared.push({ word: window[0].word, hits });
      continue;
    }
    located.push({
      word: window[0].word,
      lastWord: window[NGRAM - 1].word,
      surah: hits[0].surah,
      ayahs: hits.map((h) => h.ayah),
    });
  }
  return { located, shared };
}

/**
 * Ayahs of `surah` that shared phrases inside the run point at. Without them,
 * ayahs repeated word for word elsewhere (23:5-8 are 70:29-32) leave a gap
 * that splits the run and drops its opening ayahs.
 */
function sharedAyahsInRun(phrases: LocatedPhrase[], shared: SharedPhrase[]): number[] {
  const { surah } = phrases[0];
  // Opening ayahs are often shared too (حم, طسم), so look a little before the
  // first unique phrase.
  const first = phrases[0].word - RUN_MARGIN_WORDS;
  const last = phrases[phrases.length - 1].lastWord;
  return shared
    .filter((p) => p.word >= first && p.word <= last)
    .flatMap((p) => p.hits.filter((h) => h.surah === surah).map((h) => h.ayah));
}

/** True when most of the next few located phrases are in `surah`. */
function switchConfirmed(phrases: LocatedPhrase[], from: number, surah: number): boolean {
  const ahead = phrases.slice(from, from + SWITCH_WINDOW);
  const needed = Math.min(SWITCH_AGREEMENT, ahead.length);
  return ahead.filter((p) => p.surah === surah).length >= needed;
}

function toRun(phrases: LocatedPhrase[], shared: SharedPhrase[], wordCount: number): RecitedRun {
  const surah = phrases[0].surah;
  const { from, to } = densestRun([...phrases.flatMap((p) => p.ayahs), ...sharedAyahsInRun(phrases, shared)]);
  const inSpan = phrases.filter((p) => p.ayahs.some((a) => a >= from && a <= to));
  const anchors: Anchor[] = inSpan
    .filter((p) => Math.max(...p.ayahs) - Math.min(...p.ayahs) <= 1)
    .map((p) => ({ word: p.word, minAyah: Math.min(...p.ayahs), maxAyah: Math.max(...p.ayahs) }));
  return {
    surah,
    fromAyah: from,
    toAyah: to,
    openingWord: inSpan[0].word,
    wordStart: Math.max(0, inSpan[0].word - RUN_MARGIN_WORDS),
    wordEnd: Math.min(wordCount - 1, inSpan[inSpan.length - 1].lastWord + RUN_MARGIN_WORDS),
    anchors,
  };
}

/**
 * When the ASR skips speech just before a new surah, it can time that surah's
 * first word at the start of the skipped stretch. Move such words up against
 * the word they lead into.
 */
export function rejoinOpenings(
  words: AlignmentWord[],
  runs: Array<Pick<RecitedRun, "openingWord">>,
): AlignmentWord[] {
  const out = [...words];
  for (const { openingWord } of runs) {
    for (let k = openingWord + OPENING_WORDS - 1; k >= openingWord; k--) {
      const next = out[k + 1];
      if (!next || next.startMs - out[k].endMs < DETACHED_PAUSE_MS) continue;
      out[k] = { ...out[k], startMs: next.startMs - OPENING_WORD_MS, endMs: next.startMs };
    }
  }
  return out;
}

/** The word in [first, last) followed by the longest silence. */
function longestPauseAfter(words: AlignmentWord[], first: number, last: number): number {
  let best = first;
  let bestPause = -Infinity;
  for (let i = first; i < last; i++) {
    const pause = words[i + 1].startMs - words[i].endMs;
    if (pause > bestPause) {
      bestPause = pause;
      best = i;
    }
  }
  return best;
}

/** Stop neighbouring runs' margins overlapping: part them at the longest pause. */
function separateRuns(runs: RecitedRun[], words: AlignmentWord[]): void {
  for (let i = 1; i < runs.length; i++) {
    const before = runs[i - 1];
    const after = runs[i];
    const lastLocated = Math.max(before.wordStart, before.wordEnd - RUN_MARGIN_WORDS);
    const firstLocated = after.openingWord;
    if (firstLocated <= lastLocated) continue;
    const split = longestPauseAfter(words, lastLocated, firstLocated);
    before.wordEnd = Math.min(before.wordEnd, split);
    after.wordStart = Math.max(after.wordStart, split + 1);
  }
}

/** True when a phrase jumps far backwards in the same surah and the next phrases confirm it. */
function rewindConfirmed(
  phrases: LocatedPhrase[],
  from: number,
  surah: number,
  highestAyah: number,
): boolean {
  const ahead = phrases.slice(from, from + SWITCH_WINDOW).filter((p) => p.surah === surah);
  if (ahead.length < REWIND_AGREEMENT) return false;
  const rewound = ahead.filter((p) => Math.max(...p.ayahs) <= highestAyah - REWIND_SPLIT_AYAHS);
  return rewound.length >= REWIND_AGREEMENT;
}

/**
 * Split a recording into the surah runs it recites, in order. Returns an
 * empty list when too little of it matches the Qur'an to say.
 */
export function findRecitedRuns(words: AlignmentWord[], index: PassageIndex): RecitedRun[] {
  const { located: phrases, shared } = locatePhrases(
    words.map((w) => w.text),
    index,
  );
  const groups: LocatedPhrase[][] = [];
  let current: LocatedPhrase[] = [];
  let highestAyah = 0;
  phrases.forEach((phrase, i) => {
    const runSurah = current[0]?.surah;
    if (runSurah !== undefined && phrase.surah !== runSurah) {
      if (!switchConfirmed(phrases, i, phrase.surah)) return;
      groups.push(current);
      current = [];
      highestAyah = 0;
    } else if (
      runSurah !== undefined &&
      current.length >= MIN_RUN_PHRASES &&
      Math.max(...phrase.ayahs) <= highestAyah - REWIND_SPLIT_AYAHS &&
      rewindConfirmed(phrases, i, runSurah, highestAyah)
    ) {
      groups.push(current);
      current = [];
      highestAyah = 0;
    }
    current.push(phrase);
    if (Math.max(...phrase.ayahs) - Math.min(...phrase.ayahs) <= 1) {
      highestAyah = Math.max(highestAyah, Math.max(...phrase.ayahs));
    }
  });
  if (current.length) groups.push(current);

  const runs = groups
    .filter((g) => g.length >= MIN_RUN_PHRASES)
    .map((g) => toRun(g, shared, words.length));
  separateRuns(runs, rejoinOpenings(words, runs));
  return runs;
}

/**
 * Anchors for a recording already known to recite `surah` (manual imports):
 * phrases that occur once in the given ayahs.
 */
export function anchorsIn(asrTexts: string[], ayahs: VerseText[]): Anchor[] {
  return locatePhrases(asrTexts, buildPassageIndex(ayahs))
    .located.filter((p) => Math.max(...p.ayahs) - Math.min(...p.ayahs) <= 1)
    .map((p) => ({ word: p.word, minAyah: Math.min(...p.ayahs), maxAyah: Math.max(...p.ayahs) }));
}

/**
 * Cut a run into chunks of about `maxWords` Qur'an words, ending at ayah ends.
 * Each cut in the recording sits between the last anchor before the ayah end
 * and the first one after it, or is interpolated when no anchor is near.
 */
export function chunkRun(
  run: Pick<RecitedRun, "fromAyah" | "toAyah" | "wordStart" | "wordEnd" | "anchors">,
  wordsPerAyah: Map<number, number>,
  maxWords: number,
): RunChunk[] {
  const groups: Array<{ fromAyah: number; toAyah: number }> = [];
  let start = run.fromAyah;
  let count = 0;
  for (let ayah = run.fromAyah; ayah <= run.toAyah; ayah++) {
    count += wordsPerAyah.get(ayah) ?? 0;
    if (count >= maxWords && ayah < run.toAyah) {
      groups.push({ fromAyah: start, toAyah: ayah });
      start = ayah + 1;
      count = 0;
    }
  }
  groups.push({ fromAyah: start, toAyah: run.toAyah });
  if (groups.length === 1) return [{ ...groups[0], wordStart: run.wordStart, wordEnd: run.wordEnd }];

  const totalWords = [...Array(run.toAyah - run.fromAyah + 1)].reduce(
    (sum: number, _, i) => sum + (wordsPerAyah.get(run.fromAyah + i) ?? 0),
    0,
  );
  let wordsSoFar = 0;
  const cuts = groups.slice(0, -1).map((group) => {
    for (let a = group.fromAyah; a <= group.toAyah; a++) wordsSoFar += wordsPerAyah.get(a) ?? 0;
    const after = run.anchors.filter((a) => a.minAyah > group.toAyah).map((a) => a.word);
    const firstAfter = after.length ? Math.min(...after) : null;
    const before = run.anchors
      .filter((a) => a.maxAyah <= group.toAyah && (firstAfter === null || a.word < firstAfter))
      .map((a) => a.word);
    const lastBefore = before.length ? Math.max(...before) : null;
    if (firstAfter !== null && lastBefore !== null) return Math.floor((lastBefore + firstAfter) / 2);
    const share = totalWords ? wordsSoFar / totalWords : 0.5;
    return Math.round(run.wordStart + share * (run.wordEnd - run.wordStart));
  });

  return groups.map((group, i) => ({
    ...group,
    wordStart: i === 0 ? run.wordStart : cuts[i - 1] + 1,
    wordEnd: i === groups.length - 1 ? run.wordEnd : cuts[i],
  }));
}
