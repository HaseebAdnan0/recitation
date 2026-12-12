// ─────────────────────────────────────────────────────────────────────────
// The part of an ayah's translation that goes with some of its Arabic words.
// Translations have no word times, so this is an estimate: words of the
// word-by-word meanings that also appear in the translation show where each
// Arabic word is, and cuts land on the nearest sensible word break.
// Pure + unit-testable.
// ─────────────────────────────────────────────────────────────────────────

import { textPieces } from "@/lib/render/translation-text";
import type { AyahWord } from "@/lib/types";

/** Words compare by their first letters, so "believed" matches "believers". */
const STEM_LENGTH = 5;
/** Very short words are everywhere and locate nothing. */
const MIN_MATCH_LENGTH = 4;
/** How many characters off the estimate a cut may move to reach a comma or full stop. */
const PUNCTUATION_PULL = 14;
/** How many characters off the estimate a cut may move to avoid ending on "the" or "of". */
const DANGLING_PUSH = 10;

/** The same for a cut inside brackets, which leaves half a pair on each side. */
const BRACKET_PUSH = 30;

const DANGLING = new Set(["a", "an", "the", "of", "to", "in", "and", "or", "for", "from", "with", "is", "are", "who", "that", "by", "on", "their", "his", "your", "our", "its"]);

interface TextWord {
  stem: string;
  start: number;
  end: number;
}

/** Arabic words `[0, index)` are translated by the text before `at`. */
interface Anchor {
  index: number;
  at: number;
}

function wordsIn(text: string): TextWord[] {
  return textPieces(text).map(({ start, end }) => ({
    stem: text.slice(start, end).toLowerCase().replace(/[^\p{L}]/gu, "").slice(0, STEM_LENGTH),
    start,
    end,
  }));
}

/** Where Arabic words are in the translation: the longest run of meanings found in order. */
function findAnchors(text: TextWord[], words: AyahWord[]): Anchor[] {
  const meanings = words.flatMap(({ translation }, index) =>
    wordsIn(translation ?? "")
      .filter(({ stem }) => stem.length >= MIN_MATCH_LENGTH)
      .map(({ stem }) => ({ stem, index })),
  );
  const rows = meanings.length + 1;
  const cols = text.length + 1;
  const length = new Uint16Array(rows * cols);
  for (let m = rows - 2; m >= 0; m--) {
    for (let t = cols - 2; t >= 0; t--) {
      length[m * cols + t] =
        meanings[m].stem === text[t].stem
          ? length[(m + 1) * cols + t + 1] + 1
          : Math.max(length[(m + 1) * cols + t], length[m * cols + t + 1]);
    }
  }
  const anchors: Anchor[] = [];
  for (let m = 0, t = 0; m < rows - 1 && t < cols - 1; ) {
    if (meanings[m].stem === text[t].stem) {
      anchors.push({ index: meanings[m].index + 0.5, at: (text[t].start + text[t].end) / 2 });
      m++;
      t++;
    } else if (length[(m + 1) * cols + t] >= length[m * cols + t + 1]) m++;
    else t++;
  }
  return anchors;
}

function isInsideBrackets(text: string, at: number): boolean {
  const before = text.slice(0, at);
  return before.lastIndexOf("[") > before.lastIndexOf("]") || before.lastIndexOf("(") > before.lastIndexOf(")");
}

/** Where in `text` each Arabic word begins; the last entry is the end of the text. */
function cutPoints(text: string, words: AyahWord[]): number[] {
  const textWords = wordsIn(text);
  const anchors = [{ index: 0, at: 0 }, ...findAnchors(textWords, words), { index: words.length, at: text.length }];
  const breaks = textWords.slice(1).map(({ start }, i) => {
    const previous = text.slice(textWords[i].start, textWords[i].end);
    const isPunctuated = /[.,;:!?—–،؛؟۔।。，、；：！？]["'”’\])]*$/.test(previous);
    const cost = isPunctuated ? -PUNCTUATION_PULL : DANGLING.has(previous.toLowerCase()) ? DANGLING_PUSH : 0;
    return { at: start, cost: isInsideBrackets(text, start) ? cost + BRACKET_PUSH : cost };
  });

  const cuts = [0];
  for (let index = 1; index < words.length; index++) {
    const before = anchors.findLast((anchor) => anchor.index <= index)!;
    const after = anchors.find((anchor) => anchor.index > index)!;
    const share = (index - before.index) / (after.index - before.index);
    const ideal = before.at + share * (after.at - before.at);
    const inReach = breaks.filter(({ at }) => at > before.at && at <= after.at && at >= cuts[cuts.length - 1]);
    const costOf = ({ at, cost }: { at: number; cost: number }) => Math.abs(at - ideal) + cost;
    const best = inReach.length > 0 ? inReach.reduce((a, b) => (costOf(b) < costOf(a) ? b : a)) : null;
    cuts.push(best?.at ?? cuts[cuts.length - 1]);
  }
  return [...cuts, text.length];
}

/** The translation of an ayah's words `from` to `to`, never empty unless `text` is. */
export function sliceTranslation(text: string, words: AyahWord[], from: number, to: number): string {
  const firstIndex = words.findIndex(({ position }) => position >= from);
  if (firstIndex === -1) return text;
  let first = firstIndex;
  let last = Math.max(first, words.findLastIndex(({ position }) => position <= to));
  const cuts = cutPoints(text, words);
  while (cuts[last + 1] <= cuts[first] && last < words.length - 1) last++;
  while (cuts[last + 1] <= cuts[first] && first > 0) first--;
  return text
    .slice(cuts[first], cuts[last + 1])
    .trim()
    .replace(/^[—–-]\s*/, "");
}
