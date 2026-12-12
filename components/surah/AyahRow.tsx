"use client";

import type { Ayah } from "@/lib/types";
import { cn } from "@/lib/utils";

const ARABIC_DIGITS = new Intl.NumberFormat("ar-EG", { useGrouping: false });
const RUNS_ON_NOTE = "Ends with a لا sign. The meaning runs on, so end clips elsewhere.";

/** A single selectable ayah row: checkbox, number badge, Arabic, translation. */
export function AyahRow({
  ayah,
  selected,
  onToggle,
}: {
  ayah: Ayah;
  selected: boolean;
  onToggle: () => void;
}) {
  const runsOn = ayah.words?.at(-1)?.stopMark === "la";

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      onClick={onToggle}
      className={cn(
        "group flex w-full gap-4 rounded-2xl border p-5 text-start transition-colors",
        "outline-none focus-visible:ring-2 focus-visible:ring-emerald/40",
        selected
          ? "border-emerald/40 bg-emerald/5"
          : "border-border bg-surface hover:border-border-strong hover:bg-surface-2",
      )}
    >
      <span
        className={cn(
          "mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors",
          selected
            ? "border-emerald bg-emerald text-black"
            : "border-border-strong bg-transparent text-transparent group-hover:border-emerald/50",
        )}
        aria-hidden
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "mt-1 flex h-7 min-w-7 items-center justify-center rounded-full px-2 text-xs font-medium",
              selected
                ? "bg-emerald/15 text-emerald"
                : "bg-surface-2 text-faint",
            )}
          >
            {ayah.number}
          </span>
          <p className="arabic flex-1 text-start text-2xl leading-[2.1] text-fg sm:text-3xl">
            {ayah.arabic}
            {/* A no-break space keeps the end marker on the line of the last word. */}
            {" "}
            <span
              title={runsOn ? RUNS_ON_NOTE : undefined}
              aria-label={runsOn ? `End of ayah ${ayah.number}. ${RUNS_ON_NOTE}` : `End of ayah ${ayah.number}`}
              className={cn("whitespace-nowrap", runsOn ? "text-gold" : "text-faint")}
            >
              ﴿{ARABIC_DIGITS.format(ayah.number)}﴾
            </span>
          </p>
        </div>
        {ayah.translation && (
          <p className="mt-3 ps-10 text-sm leading-relaxed text-muted">
            {ayah.translation}
          </p>
        )}
      </div>
    </button>
  );
}
