"use client";

import { useState } from "react";
import type { Ayah } from "@/lib/types";
import { judgeCut, MARK_LABEL, type AyahStops, type CutVerdict } from "@/lib/quran/waqf";
import { cn } from "@/lib/utils";
import { SEVERITY_DOT } from "@/components/passage/severity";

type Edge = "start" | "end";

/** The verdict for starting at, or ending after, word `position`. */
function verdictFor(stops: AyahStops[], ayah: Ayah, edge: Edge, position: number): CutVerdict {
  if (edge === "end") return judgeCut(stops, { ayah: ayah.number, word: position });
  if (position > 1) return judgeCut(stops, { ayah: ayah.number, word: position - 1 });
  const previous = stops.find((a) => a.number === ayah.number - 1);
  return judgeCut(stops, { ayah: ayah.number - 1, word: previous?.words?.length ?? 0 });
}

/**
 * Pick the word a passage starts at (in its first ayah) or ends at (in its
 * last ayah). Each word carries a dot for how sound that edge would be.
 */
export function WordTrimmer({
  ayah,
  edge,
  value,
  onChange,
  stops,
  disabledReason,
}: {
  ayah: Ayah;
  edge: Edge;
  /** Chosen word position, or null for the whole ayah. */
  value: number | null;
  onChange: (word: number | null) => void;
  stops: AyahStops[];
  /** When set, trimming is unavailable and this explains why. */
  disabledReason?: string;
}) {
  const [open, setOpen] = useState(value !== null);
  const words = ayah.words ?? [];
  if (words.length < 2) return null;

  const lastWord = words.length;
  const isKept = (position: number) =>
    value === null || (edge === "start" ? position >= value : position <= value);
  const summary =
    value === null
      ? edge === "start"
        ? `Start mid-ayah ${ayah.number}`
        : `End mid-ayah ${ayah.number}`
      : edge === "start"
        ? `Starts at word ${value} of ayah ${ayah.number}`
        : `Ends at word ${value} of ayah ${ayah.number}`;

  return (
    <div className="rounded-xl border border-border bg-surface/60 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="text-xs text-muted transition-colors hover:text-fg"
        >
          <span className="inline-block rtl:-scale-x-100">{open ? "▾" : "▸"}</span> {summary}
        </button>
        {value !== null && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="ms-auto text-xs text-emerald hover:underline"
          >
            Use whole ayah
          </button>
        )}
      </div>

      {open && disabledReason && <p className="mt-2 text-xs text-faint">{disabledReason}</p>}

      {open && !disabledReason && (
        <>
          <p className="mt-2 text-xs text-faint">
            {edge === "start" ? "Tap the first word to recite." : "Tap the last word to recite."} Dots
            rate each stopping point: green recommended, gold allowed, red avoid.
          </p>
          <div dir="rtl" className="mt-3 flex flex-wrap gap-2">
            {words.map((word) => {
              const verdict = verdictFor(stops, ayah, edge, word.position);
              const wholeAyah =
                (edge === "start" && word.position === 1) ||
                (edge === "end" && word.position === lastWord);
              return (
                <button
                  key={word.position}
                  type="button"
                  title={`${verdict.message}${word.stopMark ? ` Sign: ${MARK_LABEL[word.stopMark]}` : ""}`}
                  onClick={() => onChange(wholeAyah ? null : word.position)}
                  className={cn(
                    "arabic relative rounded-lg border px-2.5 pb-1 pt-2 text-xl transition-colors",
                    isKept(word.position)
                      ? "border-emerald/40 bg-emerald/10 text-fg"
                      : "border-border bg-transparent text-faint hover:text-muted",
                    value === word.position && "ring-2 ring-emerald/60",
                  )}
                >
                  {word.textUthmani}
                  <span
                    aria-hidden
                    className={cn(
                      "absolute -top-1 h-2 w-2 rounded-full",
                      edge === "start" ? "-right-1" : "-left-1",
                      SEVERITY_DOT[verdict.severity],
                    )}
                  />
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
