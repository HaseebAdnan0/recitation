"use client";

import { useRouter } from "next/navigation";
import type { SurahMeta } from "@/lib/types";
import { cn } from "@/lib/utils";

function placeLabel(place: SurahMeta["revelationPlace"]): string {
  return place === "makkah" ? "Meccan" : "Medinan";
}

/** A single surah card in the library grid. Routes to /surah/{number}. */
export function SurahCard({ surah }: { surah: SurahMeta }) {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => router.push(`/surah/${surah.number}`)}
      className={cn(
        "group card flex w-full items-start gap-4 p-5 text-left",
        "transition-colors hover:border-border-strong hover:bg-surface-2",
        "outline-none focus-visible:ring-2 focus-visible:ring-emerald/40",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
          "border border-border bg-surface-2 text-sm font-medium text-muted",
          "transition-colors group-hover:border-emerald/40 group-hover:text-emerald",
        )}
      >
        {surah.number}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate font-display text-xl leading-tight text-fg">
              {surah.nameSimple}
            </div>
            <div className="truncate text-xs text-muted">{surah.nameEnglish}</div>
          </div>
          <div className="arabic shrink-0 text-2xl leading-none text-gold">
            {surah.nameArabic}
          </div>
        </div>
        <div className="mt-3 text-xs text-faint">
          {surah.versesCount} verses · {placeLabel(surah.revelationPlace)}
        </div>
      </div>
    </button>
  );
}
