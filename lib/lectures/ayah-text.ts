// What a quoted ayah shows: its verified words, a published translation and where it is.

import { ayahOf, surahOf, type AyahQuote } from "@/lib/lectures/captions";
import { getSurah } from "@/lib/quran/api";
import { sliceTranslation } from "@/lib/render/translation-slice";
import type { Ayah, AyahWord } from "@/lib/types";

/** Ayahs with their words, and one translation, both by surah. */
export interface AyahLibrary {
  ayahs: ReadonlyMap<number, Ayah[]>;
  translations: ReadonlyMap<number, ReadonlyMap<number, string>>;
}

export interface QuoteText {
  ayah: Ayah;
  words: AyahWord[];
  arabic: string;
  /** Undefined until the translation loads. */
  translation?: string;
  /** Such as "Al-Baqarah 2:255". */
  reference: string;
}

export function referenceOf(quote: AyahQuote): string {
  return `${getSurah(surahOf(quote))?.nameSimple ?? ""} ${quote.verseKey}`.trim();
}

/** A quote's text, or null until its words have loaded. */
export function quoteText(quote: AyahQuote, { ayahs, translations }: AyahLibrary): QuoteText | null {
  const ayah = ayahs.get(surahOf(quote))?.find(({ number }) => number === ayahOf(quote));
  const whole = translations.get(surahOf(quote))?.get(ayahOf(quote));
  if (!ayah?.words) return null;
  const words = ayah.words.filter(({ position }) => position >= quote.fromWord && position <= quote.toWord);
  if (words.length === 0) return null;
  const isWhole = words.length === ayah.words.length;
  return {
    ayah,
    words,
    arabic: words.map(({ textUthmani }) => textUthmani).join(" "),
    translation: whole && (isWhole ? whole : sliceTranslation(whole, ayah.words, quote.fromWord, quote.toWord)),
    reference: referenceOf(quote),
  };
}
