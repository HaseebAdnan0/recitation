"use client";

import { useState } from "react";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { SurahCard } from "@/components/library/SurahCard";
import { Button } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/controls";
import { getSurahs } from "@/lib/quran/api";
import { matchesSurah } from "@/lib/quran/search";
import { cn } from "@/lib/utils";

/** Surahs shown before the rest are asked for. */
const PREVIEW_COUNT = 6;

/** Surahs to make a video from, narrowed to a search or to one surah. */
export function SurahPicker({ search, surahNumber }: { search: string; surahNumber?: number }) {
  const t = useTranslator();
  const [expanded, setExpanded] = useState(false);

  const found = getSurahs().filter(
    (surah) => (surahNumber === undefined || surah.number === surahNumber) && matchesSurah(surah, search),
  );
  if (found.length === 0) return null;
  const shown = expanded ? found : found.slice(0, PREVIEW_COUNT);

  return (
    <section data-tour="home-surahs" aria-label={t("library.surahs")} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <Eyebrow>{t("library.fromSurah")}</Eyebrow>
        {found.length > PREVIEW_COUNT && (
          <Button size="sm" variant="ghost" aria-expanded={expanded} onClick={() => setExpanded((open) => !open)}>
            {expanded ? t("library.showFewer") : t("library.showAll", { count: found.length })}
          </Button>
        )}
      </div>
      <div
        className={cn(
          "gap-4 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(17rem,1fr))]",
          expanded ? "grid" : "-mx-5 flex overflow-x-auto px-5 pb-2 max-sm:*:w-72 max-sm:*:shrink-0 sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0",
        )}
      >
        {shown.map((surah) => (
          <SurahCard key={surah.number} surah={surah} />
        ))}
      </div>
    </section>
  );
}
