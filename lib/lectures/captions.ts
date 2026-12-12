// ─────────────────────────────────────────────────────────────────────────
// The captions of a talk: timed words cut into lines short enough to read, and
// quoted ayahs on captions of their own. Pure + unit-testable.
// ─────────────────────────────────────────────────────────────────────────

import type { AyahPart, Quote } from "@/lib/lectures/find-quotes";
import type { AlignmentWord } from "@/lib/types";

/** Two lines of subtitles. */
const MAX_CHARS = 84;
const MAX_CAPTION_MS = 6000;
/** A silence this long ends a caption. */
const PAUSE_MS = 700;
/** A caption at least this long ends at the next comma. */
const CLAUSE_CHARS = 45;
/** Short captions stay this long when nothing follows. */
const MIN_CAPTION_MS = 1000;
/** Most Qur'an words on one caption. */
const MAX_AYAH_WORDS = 14;

const SENTENCE_END = /[.!?؟۔]["'”’)\]]*$/;
const CLAUSE_END = /[,;:،؛]["'”’)\]]*$/;

/** Words `fromWord..toWord` of one ayah, whose text always comes from the Qur'an and never from the transcript. */
export interface AyahQuote {
  verseKey: string;
  fromWord: number;
  toWord: number;
}

export interface LectureCaption {
  id: string;
  startMs: number;
  endMs: number;
  /** What the transcript heard, as edited. */
  text: string;
  /** Its machine translation, as edited. */
  translation?: string;
  /** The ayah shown in place of the text. */
  quote?: AyahQuote;
  /** Ayahs this may be, likeliest first, for a person to confirm. */
  suggestions?: AyahQuote[];
}

type DraftCaption = Omit<LectureCaption, "id">;

const textOf = (words: AlignmentWord[]) =>
  words
    .map(({ text }) => text.trim())
    .filter(Boolean)
    .join(" ");

/** Cut ordinary speech at sentences, pauses and commas, never past what fits. */
export function splitSpeech(words: AlignmentWord[]): DraftCaption[] {
  const groups: AlignmentWord[][] = [];
  let group: AlignmentWord[] = [];
  words.forEach((word, i) => {
    const isTooLong =
      group.length > 0 &&
      (textOf([...group, word]).length > MAX_CHARS || word.endMs - group[0].startMs > MAX_CAPTION_MS);
    if (isTooLong) {
      groups.push(group);
      group = [];
    }
    group.push(word);
    const next = words[i + 1];
    const isPause = next !== undefined && next.startMs - word.endMs >= PAUSE_MS;
    const isClause = CLAUSE_END.test(word.text) && textOf(group).length >= CLAUSE_CHARS;
    if (isPause || isClause || SENTENCE_END.test(word.text)) {
      groups.push(group);
      group = [];
    }
  });
  if (group.length > 0) groups.push(group);
  return groups
    .map((spoken) => ({ startMs: spoken[0].startMs, endMs: spoken[spoken.length - 1].endMs, text: textOf(spoken) }))
    .filter(({ text }) => text);
}

const quoteOf = ({ verseKey, fromWord, toWord }: AyahPart): AyahQuote => ({ verseKey, fromWord, toWord });

/** One ayah's part of a quote, over as many captions as it needs, cut evenly by words. */
function quoteCaptions(
  { verseKey, fromWord, toWord, wordStart, wordEnd }: AyahPart,
  words: AlignmentWord[],
  isCertain: boolean,
  alternatives: AyahPart[],
): DraftCaption[] {
  const ayahWords = toWord - fromWord + 1;
  const heard = wordEnd - wordStart + 1;
  const count = Math.min(heard, Math.ceil(ayahWords / MAX_AYAH_WORDS));
  const cut = (total: number, part: number) => Math.round((total * part) / count);
  return Array.from({ length: count }, (_, part) => {
    const said = words.slice(wordStart + cut(heard, part), wordStart + cut(heard, part + 1));
    const ayah = {
      verseKey,
      fromWord: fromWord + cut(ayahWords, part),
      toWord: fromWord + cut(ayahWords, part + 1) - 1,
    };
    return {
      startMs: said[0].startMs,
      endMs: said[said.length - 1].endMs,
      text: textOf(said),
      ...(isCertain
        ? { quote: ayah }
        : { suggestions: count === 1 ? [ayah, ...alternatives.map(quoteOf)] : [ayah] }),
    };
  });
}

/** Keep captions from overlapping, and on screen long enough to read. */
function timed(captions: DraftCaption[]): LectureCaption[] {
  return captions.map((caption, i) => {
    const nextStart = captions[i + 1]?.startMs ?? Infinity;
    const wanted = Math.max(caption.endMs, caption.startMs + MIN_CAPTION_MS);
    return { ...caption, id: `caption-${i + 1}`, endMs: Math.max(caption.startMs + 1, Math.min(wanted, nextStart)) };
  });
}

export function buildCaptions(words: AlignmentWord[], quotes: Quote[]): LectureCaption[] {
  const captions: DraftCaption[] = [];
  let next = 0;
  for (const { parts, isCertain, alternatives } of quotes) {
    for (const [i, part] of parts.entries()) {
      // Parts can share a heard word when the mushaf writes two as one.
      const wordStart = Math.max(next, part.wordStart);
      if (part.wordEnd < wordStart) continue;
      captions.push(...splitSpeech(words.slice(next, wordStart)));
      const others = alternatives.flatMap((other) => (other.length === parts.length ? [other[i]] : []));
      captions.push(...quoteCaptions({ ...part, wordStart }, words, isCertain, others));
      next = part.wordEnd + 1;
    }
  }
  captions.push(...splitSpeech(words.slice(next)));
  return timed(captions);
}

/** Captions a machine translation is needed for: ayahs get a published one. */
export const needsTranslation = ({ quote, text }: LectureCaption) => !quote && text.trim() !== "";

export const surahOf = ({ verseKey }: AyahQuote) => Number(verseKey.split(":")[0]);
export const ayahOf = ({ verseKey }: AyahQuote) => Number(verseKey.split(":")[1]);
