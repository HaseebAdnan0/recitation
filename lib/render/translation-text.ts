// ─────────────────────────────────────────────────────────────────────────
// How a translation is written: its direction, where its lines may break and
// the fonts that have its letters. Pure + unit-testable.
// ─────────────────────────────────────────────────────────────────────────

const RTL_LETTER = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Thaana}\p{Script=Nko}]/u;
const LETTER = /\p{L}/gu;
/** Written without spaces between words. */
const UNSPACED_LETTER = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Khmer}]/u;
const OPENING_PUNCTUATION = /^[\p{Ps}\p{Pi}]+$/u;

/** Google Fonts families by the letters they are for. Kana comes before Han, so Japanese gets Japanese forms. */
const SCRIPT_FAMILIES: ReadonlyArray<{ letters: RegExp; family: string }> = [
  { letters: /\p{Script=Arabic}/u, family: "Noto Naskh Arabic" },
  { letters: /\p{Script=Hebrew}/u, family: "Noto Sans Hebrew" },
  { letters: /\p{Script=Thaana}/u, family: "Noto Sans Thaana" },
  { letters: /\p{Script=Nko}/u, family: "Noto Sans NKo" },
  { letters: /\p{Script=Devanagari}/u, family: "Noto Sans Devanagari" },
  { letters: /\p{Script=Bengali}/u, family: "Noto Sans Bengali" },
  { letters: /\p{Script=Gujarati}/u, family: "Noto Sans Gujarati" },
  { letters: /\p{Script=Tamil}/u, family: "Noto Sans Tamil" },
  { letters: /\p{Script=Telugu}/u, family: "Noto Sans Telugu" },
  { letters: /\p{Script=Kannada}/u, family: "Noto Sans Kannada" },
  { letters: /\p{Script=Malayalam}/u, family: "Noto Sans Malayalam" },
  { letters: /\p{Script=Sinhala}/u, family: "Noto Sans Sinhala" },
  { letters: /\p{Script=Thai}/u, family: "Noto Sans Thai" },
  { letters: /\p{Script=Khmer}/u, family: "Noto Sans Khmer" },
  { letters: /\p{Script=Ethiopic}/u, family: "Noto Sans Ethiopic" },
  { letters: /\p{Script=Hangul}/u, family: "Noto Sans KR" },
  { letters: /[\p{Script=Hiragana}\p{Script=Katakana}]/u, family: "Noto Sans JP" },
  { letters: /\p{Script=Han}/u, family: "Noto Sans SC" },
];

/** Whether most of the letters in `text` pass, so a borrowed word or a ﷺ does not decide for the rest. */
function isMostly(text: string, isMatch: (letter: string) => boolean): boolean {
  const letters = text.match(LETTER) ?? [];
  return letters.filter(isMatch).length * 2 > letters.length;
}

export function textDirection(text: string): "rtl" | "ltr" {
  return isMostly(text, (letter) => RTL_LETTER.test(letter)) ? "rtl" : "ltr";
}

/** The families with the letters of `text` that the site's own fonts may lack. */
export function scriptFamilies(text: string): string[] {
  return SCRIPT_FAMILIES.filter(({ letters }) => letters.test(text)).map(({ family }) => family);
}

/** The CSS font family for `text`: `baseFamily`, with the fonts of its script first when it is in another one. */
export function translationFamily(text: string, baseFamily: string): string {
  const families = scriptFamilies(text);
  if (families.length === 0) return baseFamily;
  const quoted = families.map((family) => `"${family}"`).join(", ");
  const isInOtherScript = isMostly(text, (letter) => SCRIPT_FAMILIES.some(({ letters }) => letters.test(letter)));
  return isInOtherScript ? `${quoted}, ${baseFamily}` : `${baseFamily}, ${quoted}`;
}

/** A part of a text that stays on one line. */
export interface TextPiece {
  start: number;
  end: number;
}

/** The words of a run without spaces, each with the punctuation that belongs to it. */
function unspacedPieces(run: string, runStart: number): TextPiece[] {
  const pieces: TextPiece[] = [];
  let isOpen = false;
  for (const { segment, index, isWordLike } of new Intl.Segmenter(undefined, { granularity: "word" }).segment(run)) {
    const end = runStart + index + segment.length;
    const last = pieces.at(-1);
    const isOpening = OPENING_PUNCTUATION.test(segment);
    if (last && (isOpen || (!isWordLike && !isOpening))) last.end = end;
    else pieces.push({ start: runStart + index, end });
    isOpen = isOpening;
  }
  return pieces;
}

/** Where `text` may break: at spaces, and between words in scripts that have none. */
export function textPieces(text: string): TextPiece[] {
  return [...text.matchAll(/\S+/g)].flatMap(({ 0: run, index }) =>
    UNSPACED_LETTER.test(run) ? unspacedPieces(run, index) : [{ start: index, end: index + run.length }],
  );
}

/** Greedy wrap of `text` into lines that fit `maxWidth`. */
export function wrapText(text: string, maxWidth: number, widthOf: (line: string) => number): string[] {
  const lines: TextPiece[] = [];
  for (const { start, end } of textPieces(text)) {
    const line = lines.at(-1);
    if (line && widthOf(text.slice(line.start, end)) <= maxWidth) line.end = end;
    else lines.push({ start, end });
  }
  return lines.map(({ start, end }) => text.slice(start, end));
}
