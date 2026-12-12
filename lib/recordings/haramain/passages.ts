import { ayahCount, surahNumber } from "./surahs.ts";

/** Part of the Quran named in a post. The ayahs are null when only the surah is. */
export interface Passage {
  surah: number;
  ayahs: [from: number, to: number] | null;
}

const SURAH_WORD = "sura(?:h|t|s|hs)?";
const PASSAGE_BREAK = new RegExp(`\\s*(?:&|,|;|\\+|/|\\band\\b|\\bwa\\b|\\bthen\\b)\\s*|(?<!\\s(?:-|to|till))\\s+(?=${SURAH_WORD}\\b)`, "i");
const SPLIT_ARTICLE = /\b(al|an|as|ash|at|ath|ar|az|adh|ad|u[lnrstdz])\s*-\s*(?=[a-z])/gi;
const SURAH_SPAN = /\s(?:-|to|till)\s+(?!end\b)(?=[^\d]*[a-z]{2})/i;
const AYAH_WORD = "(?:ay+a+[ht]?s?\\d?|ayaat|ayat|verses?|v)";
const PART = new RegExp(
  `^(?:${SURAH_WORD}\\b)?[\\s:.-]*([a-z'][a-z' -]*?)?[\\s:,.-]*(?:\\b${AYAH_WORD}\\b)?[\\s:.-]*(?:(\\d{1,3}):)?(?:(\\d{1,3})(?:\\s*(?:-|to|till)\\s*(?:\\d{1,3}:)?(\\d{1,3}|end))?|\\bend)?[\\s.-]*$`,
  "i",
);

interface Part {
  surah: number;
  from: number | null;
  to: number | null;
}

function readPart(text: string, previousSurah: number | null): Part | null {
  const match = text.match(PART);
  if (!match) return null;
  const [, name, statedSurah, fromText, toText] = match;
  const surah = name ? surahNumber(name) : previousSurah;
  if (!surah || (!name && !fromText)) return null;
  if (statedSurah && Number(statedSurah) !== surah) return null;
  if (!fromText) return { surah, from: null, to: null };
  const from = Number(fromText);
  const to = /end/i.test(toText ?? "") ? ayahCount(surah) : Number(toText ?? fromText);
  const exists = from >= 1 && from <= to && to <= ayahCount(surah);
  return { surah, from: exists ? from : null, to: exists ? to : null };
}

const toPassage = ({ surah, from, to }: Part): Passage => ({ surah, ayahs: from && to ? [from, to] : null });

/** "Al-Ankabut 46 - Luqman end": every surah from the first to the last. */
function readSpan(firstText: string, lastText: string): Passage[] | null {
  const first = readPart(firstText, null);
  const last = readPart(lastText.replace(/\s+end\s*$/i, ""), null);
  if (!first || !last || first.surah >= last.surah) return null;
  return Array.from({ length: last.surah - first.surah + 1 }, (_, i) => ({ surah: first.surah + i, ayahs: null }));
}

/** Every passage in a list such as "Surahs Qaf: Ayaah 31-35 & Qamar: 54-55", or null if any part is unclear. */
export function readPassages(list: string): Passage[] | null {
  const passages: Passage[] = [];
  const parts = list.replace(SPLIT_ARTICLE, "$1 ").split(PASSAGE_BREAK).filter((part) => part.trim());
  for (const part of parts) {
    const span = part.split(SURAH_SPAN);
    const previousSurah = passages.at(-1)?.surah ?? null;
    const single = span.length === 1 ? readPart(part.trim(), previousSurah) : null;
    const read = span.length === 2 ? readSpan(span[0].trim(), span[1].trim()) : single && [toPassage(single)];
    if (!read) return null;
    passages.push(...read);
  }
  return passages.length > 0 ? passages : null;
}

/** The ayahs recited, when they are one unbroken passage of one surah. */
export function unbrokenVerses(passages: Passage[]): [surah: number, fromAyah: number, toAyah: number] | null {
  let verses: [number, number, number] | null = null;
  for (const { surah, ayahs } of passages) {
    if (!ayahs) return null;
    if (verses && (verses[0] !== surah || ayahs[0] !== verses[2] + 1)) return null;
    verses = [surah, verses ? verses[1] : ayahs[0], ayahs[1]];
  }
  return verses;
}
