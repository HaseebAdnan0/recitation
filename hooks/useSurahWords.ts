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

/** Words for several surahs at once, keyed by surah. Null until all have loaded. */
export function useManySurahWords(surahs: number[]): Map<number, Ayah[]> | null {
  const key = [...new Set(surahs)].sort((a, b) => a - b).join(",");
  const [loaded, setLoaded] = useState<{ key: string; words: Map<number, Ayah[]> } | null>(null);

  useEffect(() => {
    if (!key) return;
    let alive = true;
    const numbers = key.split(",").map(Number);
    Promise.all(
      numbers.map((n) =>
        getChapterVerses(n, { translationId: 0, words: true }).catch(() => [] as Ayah[]),
      ),
    ).then((lists) => {
      if (alive) setLoaded({ key, words: new Map(numbers.map((n, i) => [n, lists[i]])) });
    });
    return () => {
      alive = false;
    };
  }, [key]);

  return loaded && loaded.key === key ? loaded.words : null;
}
