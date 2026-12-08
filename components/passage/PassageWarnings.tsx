"use client";

import type { PassageRange } from "@/lib/types";
import type { CutVerdict, PassageReview } from "@/lib/quran/waqf";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { SEVERITY_TONE } from "@/components/passage/severity";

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
  return (
    <div
      role={verdict.severity === "high" ? "alert" : "status"}
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2 text-xs",
        SEVERITY_TONE[verdict.severity],
      )}
    >
      <span className="font-medium">
        {edge}: {verdict.severity === "high" ? "not a stopping point" : "allowed, not ideal"}
      </span>
      <span className="text-fg/80">{verdict.message}</span>
      {fixLabel && onFix && (
        <Button size="sm" variant="secondary" className="ml-auto" onClick={onFix}>
          {fixLabel}
        </Button>
      )}
    </div>
  );
}

/**
 * Stop-point warnings for a passage's start and end, with one-click fixes.
 * `canApply` lets a caller hide fixes it cannot honour (e.g. custom audio that
 * has no timings outside the imported ayahs).
 */
export function PassageWarnings({
  review,
  passage,
  onApply,
  canApply = () => true,
  className,
}: {
  review: PassageReview | null;
  passage: PassageRange | null;
  onApply?: (range: PassageRange) => void;
  canApply?: (range: PassageRange) => boolean;
  className?: string;
}) {
  if (!review || !passage) return null;
  const startBad = review.start.severity !== "ok";
  const endBad = review.end.severity !== "ok";

  if (!startBad && !endBad) {
    return (
      <p className={cn("flex items-center gap-2 text-xs text-emerald", className)}>
        <span className="h-1.5 w-1.5 rounded-full bg-emerald" aria-hidden />
        Starts and ends at recommended stopping points.
      </p>
    );
  }

  const startFix = review.startFix && canApply(review.startFix) ? review.startFix : undefined;
  const endFix = review.endFix && canApply(review.endFix) ? review.endFix : undefined;

  return (
    <div className={cn("space-y-2", className)}>
      {startBad && (
        <Verdict
          edge="Start"
          verdict={review.start}
          fixLabel={startFix && startFixLabel(startFix, passage)}
          onFix={startFix && onApply ? () => onApply(startFix) : undefined}
        />
      )}
      {endBad && (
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
