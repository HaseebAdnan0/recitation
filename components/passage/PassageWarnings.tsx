"use client";

import type { PassageRange } from "@/lib/types";
import type { CutSeverity, CutVerdict, PassageReview } from "@/lib/quran/waqf";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { SEVERITY_DOT } from "@/components/passage/severity";

function startFixLabel(fix: PassageRange, current: PassageRange): string {
  return fix.fromAyah === current.fromAyah
    ? `Start at the beginning of ayah ${fix.fromAyah}`
    : `Start from ayah ${fix.fromAyah}`;
}

function endFixLabel(fix: PassageRange, current: PassageRange): string {
  return fix.toAyah === current.toAyah
    ? `End at the end of ayah ${fix.toAyah}`
    : `Extend to ayah ${fix.toAyah}`;
}

const SEVERITY_TEXT: Record<CutSeverity, string> = {
  ok: "text-emerald",
  soft: "text-gold",
  high: "text-red-300",
};

const OK_MESSAGE = "A recommended stopping point.";

/** One edge's verdict. Every severity takes the same space, so nothing jumps as it changes. */
function Verdict({
  edge,
  verdict,
  fixLabel,
  onFix,
}: {
  edge: "Start" | "End";
  verdict: CutVerdict;
  fixLabel?: string;
  onFix?: () => void;
}) {
  const { severity, message } = verdict;
  return (
    <div className="flex min-h-9 items-center gap-2 text-xs">
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", SEVERITY_DOT[severity])} aria-hidden />
      <span className={cn("w-8 shrink-0 font-medium", SEVERITY_TEXT[severity])}>{edge}</span>
      <span role={severity === "high" ? "alert" : "status"} className="min-w-0 flex-1 text-fg/80">
        {severity === "ok" ? OK_MESSAGE : message}
      </span>
      {fixLabel && onFix && (
        <Button size="sm" variant="secondary" className="shrink-0" onClick={onFix}>
          {fixLabel}
        </Button>
      )}
    </div>
  );
}

/**
 * Stop-point warnings for a passage's start and end, with one-click fixes.
 * `canApply` lets a caller hide fixes it cannot honour (e.g. custom audio that
 * has no timings outside the imported ayahs). Holds its height for every verdict,
 * unless `problemsOnly` leaves out the edges that are fine.
 */
export function PassageWarnings({
  review,
  passage,
  onApply,
  canApply = () => true,
  problemsOnly = false,
  className,
}: {
  review: PassageReview | null;
  passage: PassageRange | null;
  onApply?: (range: PassageRange) => void;
  canApply?: (range: PassageRange) => boolean;
  problemsOnly?: boolean;
  className?: string;
}) {
  if (!review || !passage) return null;
  const isShown = ({ severity }: CutVerdict) => !problemsOnly || severity !== "ok";
  if (!isShown(review.start) && !isShown(review.end)) return null;
  const startFix = review.startFix && canApply(review.startFix) ? review.startFix : undefined;
  const endFix = review.endFix && canApply(review.endFix) ? review.endFix : undefined;

  return (
    <div className={className}>
      {isShown(review.start) && (
        <Verdict
          edge="Start"
          verdict={review.start}
          fixLabel={startFix && startFixLabel(startFix, passage)}
          onFix={startFix && onApply ? () => onApply(startFix) : undefined}
        />
      )}
      {isShown(review.end) && (
        <Verdict
          edge="End"
          verdict={review.end}
          fixLabel={endFix && endFixLabel(endFix, passage)}
          onFix={endFix && onApply ? () => onApply(endFix) : undefined}
        />
      )}
    </div>
  );
}
