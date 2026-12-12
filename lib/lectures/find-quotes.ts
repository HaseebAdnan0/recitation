// ─────────────────────────────────────────────────────────────────────────
// Ayahs quoted inside a talk. Unlike a recitation, most of what is said is not
// Qur'an, and calling ordinary speech an ayah is the worst mistake this can
// make. So a quote is certain only when a long, unbroken stretch of words is
// in one place in the Qur'an. Anything weaker is offered for a person to check.
// Pure + unit-testable.
// ─────────────────────────────────────────────────────────────────────────

import { NGRAM, type PassageIndex, type VerseText } from "@/lib/align/detect-passage";
import { tokenScore } from "@/lib/align/sequence-align";
import type { AlignmentWord } from "@/lib/types";
import { normalizeArabic, range, tokenizeArabic } from "@/lib/utils";

/** Exact words needed when the quote is one or more whole ayahs. */
const MIN_WORDS_WHOLE_AYAH = 4;
/** When it starts where an ayah starts. */
const MIN_WORDS_FROM_START = 6;
/** When it starts inside an ayah, as many hadith and adhkar share such wording. */
const MIN_WORDS_FROM_MIDDLE = 10;
/** Exact words needed for each word a letter off. */
const EXACT_PER_NEAR = 6;
/** Exact words needed on both sides of a word that does not match. */
const EXACT_BESIDE_MISHEARD = 6;
/** Less than this is not worth asking about. */
const MIN_WORDS_TO_CHECK = 5;
const MIN_WORDS_TO_CHECK_WHOLE_AYAH = 2;
/** Ayahs this short have no phrase to find them by, so they are looked for whole. */
const SHORT_AYAH_WORDS = 3;
/** Shorter ones, such as الم or كلا, are said in speech all the time. */
const MIN_SHORT_AYAH_LETTERS = 5;
/** How many heard words a short ayah may be split into. */
const MAX_HEARD_FOR_SHORT_AYAH = 4;
/** Words that may differ between two matching stretches of the same quote. */
const MAX_HOP = 2;

/** Wording from the Qur'an, or close to it, that people say all the time without quoting. */
const EVERYDAY_PHRASES = [
  "بسم الله الرحمن الرحيم",
  "الحمد لله رب العالمين",
  "اعوذ بالله من الشيطان الرجيم بسم الله الرحمن الرحيم",
  "لا اله الا الله وحده لا شريك له له الملك وله الحمد وهو على كل شيء قدير",
  "لا اله الا الله وحده لا شريك له له الملك وله الحمد يحيي ويميت وهو على كل شيء قدير",
  "استغفر الله العظيم الذي لا اله الا هو الحي القيوم واتوب اليه",
  "بسم الله الذي لا يضر مع اسمه شيء في الارض ولا في السماء وهو السميع العليم",
  "لا حول ولا قوة الا بالله العلي العظيم",
  "انا لله وانا اليه راجعون",
].map((phrase) => ` ${tokenizeArabic(phrase).join(" ")} `);

/** A dua often borrows an ayah's words, so what starts this way is never certain. */
const DUA_OPENERS = new Set(["ربنا", "رب", "اللهم"].map(normalizeArabic));

const NOT_IN_QURAN = /\p{Script=Latin}/u;
/** Matches no Qur'an word, so a quote never runs across it. */
const OTHER_SPEECH = "*";

/** Words `fromWord..toWord` of one ayah (1-based). */
export interface AyahPart {
  verseKey: string;
  fromWord: number;
  toWord: number;
  /** First and last heard word (inclusive) that say it. */
  wordStart: number;
  wordEnd: number;
}

export interface Quote {
  isCertain: boolean;
  /** One for each ayah, in order. */
  parts: AyahPart[];
  /** Other places in the Qur'an the words match as well. */
  alternatives: AyahPart[][];
}

interface Heard {
  raw: string;
  token: string;
  /** Index into the transcript. */
  word: number;
}

interface GoldWord {
  raw: string;
  token: string;
  verseKey: string;
  position: number;
  isLast: boolean;
}

/**
 * Words run together without their alifs: transcripts part and join short
 * phrases freely, and normalising keeps a word's first alif but not a joined one's.
 */
const runTogether = (tokens: string[]) => tokens.join("").replace(/ا/g, "");

/** A short ayah, found by its words run together. */
interface ShortAyah {
  surah: number;
  from: number;
  to: number;
}

export interface QuoteIndex {
  phrases: PassageIndex;
  shortAyahs: Map<string, ShortAyah[]>;
  surahs: Map<number, GoldWord[]>;
  /** Where each ayah starts in its surah's words. */
  ayahStarts: Map<string, number>;
}

/** One heard word, or two run together, matched to one Qur'an word, or two. */
interface Match {
  heard: [from: number, to: number];
  gold: [from: number, to: number];
  isExact: boolean;
  /** Words on either side did not match each other. */
  hop?: { isMisheardWord: boolean };
}

interface Candidate {
  surah: number;
  matches: Match[];
  exact: number;
}

interface Choice {
  candidate: Candidate;
  /** Other places with the same words. */
  rivals: Candidate[];
}

export function buildQuoteIndex(phrases: PassageIndex, verses: VerseText[]): QuoteIndex {
  const surahs = new Map<number, GoldWord[]>();
  const ayahStarts = new Map<string, number>();
  const shortAyahs = new Map<string, ShortAyah[]>();
  for (const { verseKey, arabic } of verses) {
    const surah = Number(verseKey.split(":")[0]);
    const words = surahs.get(surah) ?? [];
    surahs.set(surah, words);
    ayahStarts.set(verseKey, words.length);
    const raws = arabic.split(/\s+/).filter((raw) => normalizeArabic(raw));
    const from = words.length;
    raws.forEach((raw, i) =>
      words.push({ raw, token: normalizeArabic(raw), verseKey, position: i + 1, isLast: i === raws.length - 1 }),
    );
    const joined = runTogether(words.slice(from).map(({ token }) => token));
    if (raws.length >= 2 && raws.length <= SHORT_AYAH_WORDS && joined.length >= MIN_SHORT_AYAH_LETTERS) {
      shortAyahs.set(joined, [...(shortAyahs.get(joined) ?? []), { surah, from, to: words.length - 1 }]);
    }
  }
  return { phrases, shortAyahs, surahs, ayahStarts };
}

function heardWords(words: AlignmentWord[]): Heard[] {
  return words.flatMap(({ text }, word) => {
    if (!/\p{L}/u.test(text)) return [];
    const token = NOT_IN_QURAN.test(text) ? "" : normalizeArabic(text);
    return [{ raw: text, token: token || OTHER_SPEECH, word }];
  });
}

const EXACT = tokenScore("=", "=");

/** Match the next words going forwards (1) or backwards (-1) from `h` and `g`. */
function matchAt(heard: Heard[], gold: GoldWord[], h: number, g: number, direction: 1 | -1): Match | null {
  const [said, written] = [heard[h], gold[g]];
  if (!said || !written || said.token === OTHER_SPEECH) return null;
  const score = tokenScore(said.token, written.token);
  if (score === EXACT) return { heard: [h, h], gold: [g, g], isExact: true };

  const pair = (at: number): [number, number] => (direction === 1 ? [at, at + 1] : [at - 1, at]);
  const joined = (words: Array<{ raw: string }>, [from, to]: [number, number]) =>
    words[from] && words[to] ? normalizeArabic(words[from].raw + words[to].raw) : null;
  // The mushaf joins words that transcripts part, as in يَٰٓأَيُّهَا.
  if (joined(heard, pair(h)) === written.token) return { heard: pair(h), gold: [g, g], isExact: true };
  if (joined(gold, pair(g)) === said.token) return { heard: [h, h], gold: pair(g), isExact: true };
  return score > 0 ? { heard: [h, h], gold: [g, g], isExact: false } : null;
}

const HOPS = [
  [1, 1],
  [1, 0],
  [0, 1],
  [2, 1],
  [1, 2],
  [2, 2],
  [2, 0],
  [0, 2],
].filter((hop) => Math.max(...hop) <= MAX_HOP);

/** Follow a quote from one side of a known phrase until the words stop matching. */
function follow(heard: Heard[], gold: GoldWord[], h: number, g: number, direction: 1 | -1): Match[] {
  const matches: Match[] = [];
  const isPhraseAt = (hAt: number, gAt: number) =>
    Array.from({ length: NGRAM }, (_, i) => heard[hAt + i * direction]?.token === gold[gAt + i * direction]?.token).every(Boolean) &&
    heard[hAt + (NGRAM - 1) * direction] !== undefined;
  let hop: Match["hop"];
  for (;;) {
    const match = matchAt(heard, gold, h, g, direction);
    if (match) {
      matches.push({ ...match, hop });
      hop = undefined;
      h += (match.heard[1] - match.heard[0] + 1) * direction;
      g += (match.gold[1] - match.gold[0] + 1) * direction;
      continue;
    }
    const next = HOPS.find(([dh, dg]) => isPhraseAt(h + dh * direction, g + dg * direction));
    if (!next) return matches;
    hop = { isMisheardWord: next[0] === 1 && next[1] === 1 };
    h += next[0] * direction;
    g += next[1] * direction;
  }
}

/** Drop inexact words at the ends, unless they are an ayah's own first or last word. */
function trimmed(matches: Match[], gold: GoldWord[]): Match[] {
  const first = matches.findIndex((m) => m.isExact || gold[m.gold[0]].position === 1);
  const last = matches.findLastIndex((m) => m.isExact || gold[m.gold[1]].isLast);
  return matches.slice(first, last + 1);
}

function candidateAt(heard: Heard[], gold: GoldWord[], surah: number, h: number, g: number): Candidate {
  const back = follow(heard, gold, h - 1, g - 1, -1);
  const ahead = follow(heard, gold, h, g, 1);
  // Going backwards a hop is noted on the word before it, so it moves to the word after.
  const before = back.map((match, i) => ({ ...match, hop: back[i + 1]?.hop })).reverse();
  const [known, ...rest] = ahead;
  const matches = trimmed([...before, { ...known, hop: back[0]?.hop }, ...rest], gold);
  return { surah, matches, exact: matches.filter((m) => m.isExact).length };
}

const startOf = ({ matches }: Candidate) => matches[0].heard[0];
const endOf = ({ matches }: Candidate) => matches[matches.length - 1].heard[1];

/** Short ayahs said whole, however the transcript parts their words. */
function shortAyahCandidates(heard: Heard[], { shortAyahs }: QuoteIndex): Candidate[] {
  const found: Candidate[] = [];
  for (let h = 0; h < heard.length; h++) {
    for (let k = 1; k <= MAX_HEARD_FOR_SHORT_AYAH && h + k <= heard.length; k++) {
      const said = heard.slice(h, h + k);
      if (said.some(({ token }) => token === OTHER_SPEECH)) break;
      for (const { surah, from, to } of shortAyahs.get(runTogether(said.map(({ token }) => token))) ?? []) {
        const matches: Match[] = [{ heard: [h, h + k - 1], gold: [from, to], isExact: true }];
        found.push({ surah, matches, exact: to - from + 1 });
      }
    }
  }
  return found;
}

function findCandidates(heard: Heard[], index: QuoteIndex): Candidate[] {
  const { phrases, surahs, ayahStarts } = index;
  const found = new Map<string, Candidate>();
  /** Heard and Qur'an word pairs already inside a candidate. */
  const covered = new Set<string>();
  for (let h = 0; h + NGRAM <= heard.length; h++) {
    const phrase = heard.slice(h, h + NGRAM).map(({ token }) => token);
    for (const { surah, ayah } of phrases.get(phrase.join(" ")) ?? []) {
      const gold = surahs.get(surah) ?? [];
      const start = ayahStarts.get(`${surah}:${ayah}`) ?? gold.length;
      for (let g = start; gold[g]?.verseKey === `${surah}:${ayah}`; g++) {
        if (covered.has(`${surah}/${h}/${g}`) || !phrase.every((token, i) => gold[g + i]?.token === token)) continue;
        const candidate = candidateAt(heard, gold, surah, h, g);
        for (const match of candidate.matches) covered.add(`${surah}/${match.heard[0]}/${match.gold[0]}`);
        if (candidate.matches.length > 0) {
          found.set(`${surah}/${startOf(candidate)}/${candidate.matches[0].gold[0]}`, candidate);
        }
      }
    }
  }
  for (const candidate of shortAyahCandidates(heard, index)) {
    const key = `${candidate.surah}/${startOf(candidate)}/${candidate.matches[0].gold[0]}`;
    if (!found.has(key)) found.set(key, candidate);
  }
  return [...found.values()];
}

function isWholeAyahs({ surah, matches }: Candidate, { surahs }: QuoteIndex): boolean {
  const gold = surahs.get(surah)!;
  return gold[matches[0].gold[0]].position === 1 && gold[matches[matches.length - 1].gold[1]].isLast;
}

/** Every word matched, but for single misheard words deep inside a long quote. */
function isUnbroken(matches: Match[]): boolean {
  const runs: number[] = [0];
  for (const { hop, isExact } of matches) {
    if (hop && !hop.isMisheardWord) return false;
    if (hop) runs.push(0);
    if (isExact) runs[runs.length - 1]++;
  }
  return runs.length === 1 || runs.every((exact) => exact >= EXACT_BESIDE_MISHEARD);
}

function isCertain(candidate: Candidate, heard: Heard[], index: QuoteIndex): boolean {
  const { surah, matches, exact } = candidate;
  const first = startOf(candidate);
  if (DUA_OPENERS.has(heard[first].token) || DUA_OPENERS.has(heard[first - 1]?.token)) return false;
  if (!isUnbroken(matches) || (matches.length - exact) * EXACT_PER_NEAR > exact) return false;
  const startsAyah = index.surahs.get(surah)![matches[0].gold[0]].position === 1;
  const needed = isWholeAyahs(candidate, index)
    ? MIN_WORDS_WHOLE_AYAH
    : startsAyah
      ? MIN_WORDS_FROM_START
      : MIN_WORDS_FROM_MIDDLE;
  return exact >= needed;
}

function isEveryday(candidate: Candidate, heard: Heard[]): boolean {
  const said = heard.slice(startOf(candidate), endOf(candidate) + 1).map(({ token }) => token);
  return EVERYDAY_PHRASES.some((phrase) => phrase.includes(` ${said.join(" ")} `));
}

function partsOf({ surah, matches }: Candidate, heard: Heard[], { surahs }: QuoteIndex): AyahPart[] {
  const gold = surahs.get(surah)!;
  const parts: AyahPart[] = [];
  for (const match of matches) {
    for (let g = match.gold[0]; g <= match.gold[1]; g++) {
      const { verseKey, position } = gold[g];
      const part = parts.at(-1);
      if (part?.verseKey === verseKey) {
        part.toWord = position;
        part.wordEnd = heard[match.heard[1]].word;
      } else {
        parts.push({
          verseKey,
          fromWord: position,
          toWord: position,
          wordStart: heard[match.heard[0]].word,
          wordEnd: heard[match.heard[1]].word,
        });
      }
    }
  }
  return parts;
}

/** Every stretch of a talk that is, or may be, a quoted ayah, in order. */
export function findQuotes(words: AlignmentWord[], index: QuoteIndex): Quote[] {
  const heard = heardWords(words);
  const isWhole = (candidate: Candidate) => isWholeAyahs(candidate, index);
  const candidates = findCandidates(heard, index)
    .filter((candidate) => {
      const needed = isWhole(candidate) ? MIN_WORDS_TO_CHECK_WHOLE_AYAH : MIN_WORDS_TO_CHECK;
      return candidate.exact >= needed && !isEveryday(candidate, heard);
    })
    .sort((a, b) => b.exact - a.exact || Number(isWhole(b)) - Number(isWhole(a)));
  const chosen: Choice[] = [];
  const choiceAt = new Map<number, Choice>();
  for (const candidate of candidates) {
    const said = range(startOf(candidate), endOf(candidate));
    const rivals = new Set(said.flatMap((h) => choiceAt.get(h) ?? []));
    if (rivals.size === 0) {
      const choice: Choice = { candidate, rivals: [] };
      chosen.push(choice);
      for (const h of said) choiceAt.set(h, choice);
    }
    for (const choice of rivals) if (candidate.exact === choice.candidate.exact) choice.rivals.push(candidate);
  }
  return chosen
    .sort((a, b) => startOf(a.candidate) - startOf(b.candidate))
    .map(({ candidate, rivals }) => ({
      isCertain: rivals.length === 0 && isCertain(candidate, heard, index),
      parts: partsOf(candidate, heard, index),
      alternatives: rivals.map((rival) => partsOf(rival, heard, index)),
    }));
}
