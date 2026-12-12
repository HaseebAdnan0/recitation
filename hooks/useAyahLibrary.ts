"use client";

import { useMemo } from "react";
import { useChapterTranslations } from "@/hooks/useChapterTranslations";
import { useManySurahWords } from "@/hooks/useSurahWords";
import type { AyahLibrary } from "@/lib/lectures/ayah-text";

const NO_AYAHS = new Map();

/** The words and one translation of every surah given. */
export function useAyahLibrary(surahs: number[], translationId: number): AyahLibrary {
  const ayahs = useManySurahWords(surahs);
  const translations = useChapterTranslations(surahs, translationId);
  return useMemo(() => ({ ayahs: ayahs ?? NO_AYAHS, translations }), [ayahs, translations]);
}
