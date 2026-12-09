"use client";

import { useStudio } from "@/lib/store";
import { ARCHIVE_MOSQUES, ARCHIVE_YEARS } from "@/lib/quran/archive";
import type { ArchiveMosque } from "@/lib/types";
import { cn } from "@/lib/utils";

const DEFAULT_YEAR = ARCHIVE_YEARS[0];

/**
 * Makkah / Madinah + Hijri year picker sitting beside the reciter picker.
 * Selecting a mosque and year streams Taraweeh directly from archive.org.
 */
export function ArchiveYearSelect({ className }: { className?: string }) {
  const archiveRecitation = useStudio((s) => s.config.archiveRecitation);
  const setArchiveRecitation = useStudio((s) => s.setArchiveRecitation);

  const mosqueValue = archiveRecitation?.mosque ?? "";
  const yearValue = archiveRecitation?.year ?? DEFAULT_YEAR;

  function handleMosqueChange(value: string) {
    if (!value) {
      setArchiveRecitation(null);
      return;
    }
    setArchiveRecitation({
      mosque: value as ArchiveMosque,
      year: archiveRecitation?.year ?? DEFAULT_YEAR,
    });
  }

  function handleYearChange(year: number) {
    setArchiveRecitation({
      mosque: archiveRecitation?.mosque ?? "makkah",
      year,
    });
  }

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="relative flex-1">
        <select
          aria-label="Makkah or Madinah by year"
          value={mosqueValue}
          onChange={(e) => handleMosqueChange(e.target.value)}
          className={cn(
            "w-full appearance-none rounded-xl border bg-surface py-2.5 pl-3 pr-9 text-sm outline-none transition-colors",
            archiveRecitation
              ? "border-emerald/50 text-fg"
              : "border-border text-muted hover:border-border-strong",
          )}
        >
          <option value="" className="bg-bg-soft">
            Makkah / Madinah by year
          </option>
          {ARCHIVE_MOSQUES.map((m) => (
            <option key={m.id} value={m.id} className="bg-bg-soft">
              {m.label}
            </option>
          ))}
        </select>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted"
          aria-hidden
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </div>

      {archiveRecitation && (
        <>
          <div className="relative w-28 shrink-0">
            <select
              aria-label="Taraweeh Hijri year"
              value={yearValue}
              onChange={(e) => handleYearChange(Number(e.target.value))}
              className="w-full appearance-none rounded-xl border border-emerald/50 bg-surface py-2.5 pl-3 pr-8 text-sm tabular-nums text-fg outline-none transition-colors hover:border-emerald"
            >
              {ARCHIVE_YEARS.map((year) => (
                <option key={year} value={year} className="bg-bg-soft">
                  {year} H
                </option>
              ))}
            </select>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted"
              aria-hidden
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </div>
          <button
            type="button"
            onClick={() => setArchiveRecitation(null)}
            aria-label="Switch back to reciter"
            title="Switch back to reciter"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-surface text-muted transition-colors hover:border-border-strong hover:text-fg"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </>
      )}
    </div>
  );
}
