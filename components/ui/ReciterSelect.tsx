"use client";

import { useStudio } from "@/lib/store";
import { getReciters, reciterLabel } from "@/lib/quran/api";
import { cn } from "@/lib/utils";

const RECITERS = getReciters();

/** Chooses the reciter used across the site, from the surah page to the Studio. */
export function ReciterSelect({ id, className }: { id?: string; className?: string }) {
  const reciterId = useStudio((s) => s.config.reciterId);
  const updateConfig = useStudio((s) => s.updateConfig);

  return (
    <div className={cn("relative", className)}>
      <select
        id={id}
        aria-label="Reciter"
        value={reciterId}
        onChange={(e) => updateConfig({ reciterId: Number(e.target.value) })}
        className={cn(
          "w-full appearance-none rounded-xl border border-border bg-surface py-2.5 pl-3 pr-10 text-sm",
          "outline-none transition-colors hover:border-border-strong",
          "focus-visible:border-border-strong focus-visible:ring-2 focus-visible:ring-emerald/40",
        )}
      >
        {RECITERS.map((r) => (
          <option key={r.id} value={r.id} className="bg-bg-soft">
            {reciterLabel(r)}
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
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
        aria-hidden
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  );
}
