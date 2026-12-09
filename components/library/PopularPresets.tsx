"use client";

import { useRouter } from "next/navigation";
import { useStudio } from "@/lib/store";
import { getSurah, getReciter, reciterLabel } from "@/lib/quran/api";
import { archiveLabel } from "@/lib/quran/archive";
import { ReciterSelect } from "@/components/ui/ReciterSelect";
import { ArchiveYearSelect } from "@/components/ui/ArchiveYearSelect";
import { Eyebrow } from "@/components/ui/controls";
import { cn, range } from "@/lib/utils";

const AL_MULK = 67;
const AR_RAHMAN = 55;
const POPULAR_SURAHS = [AL_MULK, AR_RAHMAN];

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

/** The site-wide reciter, with cards that stage a whole surah and open its page. */
export function PopularPresets() {
  const router = useRouter();
  const beginSurah = useStudio((s) => s.beginSurah);
  const setSelectedAyahs = useStudio((s) => s.setSelectedAyahs);
  const reciter = useStudio((s) => getReciter(s.config.reciterId));
  const archiveRecitation = useStudio((s) => s.config.archiveRecitation);

  const surahs = POPULAR_SURAHS.map(getSurah).filter((s) => s !== undefined);
  const sourceCaption = archiveRecitation
    ? `${archiveLabel(archiveRecitation)} (archive.org)`
    : reciter
      ? reciterLabel(reciter)
      : "Recitation";

  function stage(surahNumber: number, versesCount: number) {
    beginSurah(surahNumber);
    setSelectedAyahs(range(1, versesCount));
    router.push(`/surah/${surahNumber}`);
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <Eyebrow>Popular recitations</Eyebrow>
        <div data-tour="home-reciter" className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <label htmlFor="library-reciter" className="label-eyebrow shrink-0">
              Reciter
            </label>
            <ReciterSelect
              id="library-reciter"
              className={cn("w-full sm:w-64", archiveRecitation && "opacity-60")}
            />
          </div>
          <ArchiveYearSelect className="w-full sm:w-auto sm:min-w-[14rem]" />
        </div>
      </div>
      {archiveRecitation && (
        <p className="text-xs text-muted">
          Streaming <span className="text-emerald">{archiveLabel(archiveRecitation)}</span> directly
          from Internet Archive with credit. Choose any surah below to sync and open in Studio.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {surahs.map((surah) => (
          <button
            key={surah.number}
            type="button"
            onClick={() => stage(surah.number, surah.versesCount)}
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
                  {surah.nameSimple}
                </div>
                <div className="arabic shrink-0 text-xl text-gold">
                  {surah.nameArabic}
                </div>
              </div>
              <div className="mt-0.5 truncate text-xs text-muted">
                {sourceCaption}
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
