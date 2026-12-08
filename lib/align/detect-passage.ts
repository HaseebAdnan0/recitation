// ─────────────────────────────────────────────────────────────────────────
// Passage detection: given ASR words from an unlabelled recitation, find the
// surah and ayah span being recited. Pure + unit-testable.
//
// Every run of N consecutive normalised Qur'an words is indexed. Each ASR
// N-gram that hits the index votes for the ayahs it appears in; phrases that
// repeat across the Qur'an spread one vote over all their hits, so unique
// phrases decide the surah. The span is the matched ayahs in that surah with
// stray outliers trimmed off both ends.
// ─────────────────────────────────────────────────────────────────────────

import { tokenizeArabic } from "@/lib/utils";

export interface VerseText {
  verseKey: string;
  arabic: string;
}

export interface DetectedPassage {
  surah: number;
  fromAyah: number;
  toAyah: number;
  /** Share of ASR n-grams that matched the chosen surah (0..1). */
  confidence: number;
}

const NGRAM = 3;
/** Phrases found more often than this are too common to locate anything. */
const MAX_HITS_PER_NGRAM = 12;
/** Fraction of matched ayahs dropped from each end of the span as outliers. */
const OUTLIER_TRIM = 0.03;

interface Location {
  surah: number;
  ayah: number;
}

export type PassageIndex = Map<string, Location[]>;

function ngrams(tokens: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i + NGRAM <= tokens.length; i++) out.push(tokens.slice(i, i + NGRAM).join(" "));
  return out;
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
      const at = window[NGRAM - 1].location;
      const hits = index.get(key) ?? [];
      if (!hits.some((h) => h.surah === at.surah && h.ayah === at.ayah)) hits.push(at);
      index.set(key, hits);
    }
    carry = stream.slice(-(NGRAM - 1));
  }
  return index;
}

function percentileTrim(sorted: number[]): { from: number; to: number } {
  const drop = Math.floor(sorted.length * OUTLIER_TRIM);
  return { from: sorted[drop], to: sorted[sorted.length - 1 - drop] };
}

/**
 * Find the surah + ayah span an ASR transcript covers, or null when too little
 * of it matches the Qur'an to say.
 */
export function detectPassage(asrTexts: string[], index: PassageIndex): DetectedPassage | null {
  const tokens = asrTexts.flatMap((t) => tokenizeArabic(t));
  const grams = ngrams(tokens);
  if (grams.length === 0) return null;

  const surahVotes = new Map<number, number>();
  const ayahHits: Location[] = [];
  for (const gram of grams) {
    const hits = index.get(gram);
    if (!hits || hits.length > MAX_HITS_PER_NGRAM) continue;
    for (const hit of hits) {
      surahVotes.set(hit.surah, (surahVotes.get(hit.surah) ?? 0) + 1 / hits.length);
      ayahHits.push(hit);
    }
  }
  if (surahVotes.size === 0) return null;

  const [surah, votes] = [...surahVotes.entries()].sort((a, b) => b[1] - a[1])[0];
  const ayahs = ayahHits
    .filter((h) => h.surah === surah)
    .map((h) => h.ayah)
    .sort((a, b) => a - b);
  const { from, to } = percentileTrim(ayahs);
  return {
    surah,
    fromAyah: from,
    toAyah: to,
    confidence: Math.min(1, votes / grams.length),
  };
}
