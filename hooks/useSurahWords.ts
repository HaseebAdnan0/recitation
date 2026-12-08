"use client";

import { useEffect, useState } from "react";
import type { Ayah } from "@/lib/types";
import { getChapterVerses } from "@/lib/quran/api";

/**
 * Every ayah of a surah with its words and pause signs, for stop-point checks
 * and word trimming. Null while loading; an empty list if the fetch fails, in
 * which case the checks fall back to treating ayah ends as sound.
 */
export function useSurahWords(surahNumber: number | null): Ayah[] | null {
  const [loaded, setLoaded] = useState<{ surah: number; ayahs: Ayah[] } | null>(null);

  useEffect(() => {
    if (!surahNumber) return;
    let alive = true;
    getChapterVerses(surahNumber, { translationId: 0, words: true })
      .then((ayahs) => alive && setLoaded({ surah: surahNumber, ayahs }))
      .catch(() => alive && setLoaded({ surah: surahNumber, ayahs: [] }));
    return () => {
      alive = false;
    };
  }, [surahNumber]);

  return loaded && loaded.surah === surahNumber ? loaded.ayahs : null;
}
