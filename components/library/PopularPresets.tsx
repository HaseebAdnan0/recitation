"use client";

import { useRouter } from "next/navigation";
import { useStudio } from "@/lib/store";
import { getSurah, getReciter, DEFAULT_RECITER_ID } from "@/lib/quran/api";
import { Eyebrow } from "@/components/ui/controls";
import { cn, range } from "@/lib/utils";

interface Preset {
  surahNumber: number;
  reciterId: number;
}

// Curated popular recitations.
const PRESETS: Preset[] = [
  { surahNumber: 67, reciterId: DEFAULT_RECITER_ID }, // Al-Mulk
  { surahNumber: 55, reciterId: DEFAULT_RECITER_ID }, // Ar-Rahman
];

function PlayGlyph() {
  return (
    <span
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
        "border border-emerald/40 bg-emerald/10 text-emerald",
        "transition-colors group-hover:bg-emerald/20",
      )}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5Z" />
      </svg>
    </span>
  );
}

/** Two preset cards that stage a whole surah and route to its detail page. */
export function PopularPresets() {
  const router = useRouter();
  const beginSurah = useStudio((s) => s.beginSurah);
  const setSelectedAyahs = useStudio((s) => s.setSelectedAyahs);
  const updateConfig = useStudio((s) => s.updateConfig);

  const cards = PRESETS.map((p) => ({
    preset: p,
    surah: getSurah(p.surahNumber),
    reciter: getReciter(p.reciterId),
  })).filter((c) => c.surah);

  function stage(surahNumber: number, versesCount: number, reciterId: number) {
    beginSurah(surahNumber);
    setSelectedAyahs(range(1, versesCount));
    updateConfig({ reciterId });
    router.push(`/surah/${surahNumber}`);
  }

  return (
    <section className="space-y-4">
      <Eyebrow>Popular Recitations</Eyebrow>
      <div className="grid gap-4 sm:grid-cols-2">
        {cards.map(({ preset, surah, reciter }) => (
          <button
            key={preset.surahNumber}
            type="button"
            onClick={() =>
              stage(surah!.number, surah!.versesCount, preset.reciterId)
            }
            className={cn(
              "group card flex items-center gap-4 p-5 text-left",
              "transition-colors hover:border-border-strong hover:bg-surface-2",
              "outline-none focus-visible:ring-2 focus-visible:ring-emerald/40",
            )}
          >
            <PlayGlyph />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-3">
                <div className="font-display text-xl leading-tight text-fg">
                  {surah!.nameSimple}
                </div>
                <div className="arabic shrink-0 text-xl text-gold">
                  {surah!.nameArabic}
                </div>
              </div>
              <div className="mt-0.5 truncate text-xs text-muted">
                {reciter?.name ?? "Recitation"}
                {reciter?.style ? ` · ${reciter.style}` : ""}
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
