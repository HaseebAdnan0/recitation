import type { TranslationResource } from "@/lib/types";

/** Such as "Urdu", for the source's "urdu", or "Uighur" for "uighur, uyghur". */
export function languageLabel(languageName: string): string {
  return languageName.split(",")[0].replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/** Such as "Urdu", or "Urdu, Bayan-ul-Quran" beside another translation in Urdu. */
export function translationLabel(translation: TranslationResource, all: TranslationResource[]): string {
  const language = languageLabel(translation.languageName);
  const isOnlyOne = all.every(({ id, languageName }) => id === translation.id || languageLabel(languageName) !== language);
  return isOnlyOne ? language : `${language}, ${translation.name.trim()}`;
}
