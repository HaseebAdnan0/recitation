"use client";

import { useEffect, useState } from "react";
import { getChapterTranslation } from "@/lib/quran/api";

/** Each surah's translation by ayah number. Empty until all have loaded, or when one fails. */
export function useChapterTranslations(surahs: number[], translationId: number): Map<number, Map<number, string>> {
  const key = [...new Set(surahs)].join(",");
  const [translations, setTranslations] = useState<Map<number, Map<number, string>>>(new Map());

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const numbers = key.split(",").map(Number);
    Promise.all(numbers.map((n) => getChapterTranslation(n, translationId)))
      .then((maps) => {
        if (!cancelled) setTranslations(new Map(numbers.map((n, i) => [n, maps[i]])));
      })
      .catch(() => {
        if (!cancelled) setTranslations(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, [key, translationId]);

  return translations;
}
