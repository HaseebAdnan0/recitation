"use client";

import { useState } from "react";
import type { AudioFade, AudioFadeConfig } from "@/lib/types";
import { Eyebrow, Slider } from "@/components/ui/controls";
import { cn } from "@/lib/utils";

const MAX_FADE_MS = 3000;
const FADE_STEP_MS = 50;

const STRENGTH_PRESETS = [
  { ms: 0, label: "Off", sub: "" },
  { ms: 400, label: "Gentle", sub: "0.4s" },
  { ms: 800, label: "Smooth", sub: "0.8s" },
  { ms: 1500, label: "Slow", sub: "1.5s" },
];

function formatSec(ms: number): string {
  const sec = ms / 1000;
  return sec >= 1 ? `${Number(sec.toFixed(2))}s` : `${Number(sec.toFixed(2))}s`;
}

function plainSummary(kind: "in" | "out", durationMs: number, overlapMs: number): string {
  if (durationMs <= 0) {
    return kind === "in"
      ? "Audio starts right away at full volume."
      : "Audio stops right away at full volume.";
  }
  const outsideMs = durationMs - overlapMs;
  if (kind === "in") {
    if (overlapMs === 0) {
      return `Fades up during ${formatSec(outsideMs)} of quiet before the reciter speaks. The first word plays at full volume.`;
    }
    if (outsideMs === 0) {
      return `Starts right on the first word and rises smoothly over ${formatSec(overlapMs)}.`;
    }
    return `Starts ${formatSec(outsideMs)} before the voice and finishes fading over the first ${formatSec(overlapMs)} of speech.`;
  }
  if (overlapMs === 0) {
    return `Keeps the last word at full volume, then fades out the echo over ${formatSec(outsideMs)}.`;
  }
  if (outsideMs === 0) {
    return `Fades down gently across the final ${formatSec(overlapMs)} of the recitation.`;
  }
  return `Starts fading during the final ${formatSec(overlapMs)} of speech and finishes over ${formatSec(outsideMs)} of echo.`;
}

function SimpleFadeBar({
  kind,
  durationMs,
  overlapMs,
}: {
  kind: "in" | "out";
  durationMs: number;
  overlapMs: number;
}) {
  if (durationMs <= 0) return null;
  const outsideMs = durationMs - overlapMs;
  const outsidePct = Math.round((outsideMs / durationMs) * 100);
  const cutX = kind === "in" ? outsidePct : 100 - outsidePct;

  return (
    <div className="space-y-1.5">
      <div className="relative h-10 overflow-hidden rounded-lg border border-border bg-bg/80">
        <div className="absolute inset-y-0 left-0 bg-white/[0.03]" style={{ width: `${cutX}%` }} />
        <div className="absolute inset-y-0 right-0 bg-emerald/[0.08]" style={{ width: `${100 - cutX}%` }} />
        <svg viewBox="0 0 100 36" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          {kind === "in" ? (
            <>
              <polygon points="0,36 100,4 100,36" fill="rgba(16, 185, 129, 0.16)" />
              <line x1="0" y1="36" x2="100" y2="4" stroke="#34d399" strokeWidth="1.8" />
            </>
          ) : (
            <>
              <polygon points="0,4 100,36 0,36" fill="rgba(212, 175, 55, 0.16)" />
              <line x1="0" y1="4" x2="100" y2="36" stroke="#e5c158" strokeWidth="1.8" />
            </>
          )}
          {cutX > 0 && cutX < 100 && (
            <line
              x1={cutX}
              y1="0"
              x2={cutX}
              y2="36"
              stroke="rgba(255,255,255,0.5)"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          )}
        </svg>
        <div className="pointer-events-none absolute inset-x-2 bottom-1 flex justify-between text-[10px] text-muted">
          <span>{kind === "in" ? (outsideMs > 0 ? `Quiet (${formatSec(outsideMs)})` : "") : overlapMs > 0 ? `Voice (${formatSec(overlapMs)})` : ""}</span>
          <span>{kind === "in" ? (overlapMs > 0 ? `Voice (${formatSec(overlapMs)})` : "") : outsideMs > 0 ? `Echo (${formatSec(outsideMs)})` : ""}</span>
        </div>
      </div>
    </div>
  );
}

function SingleFadeCard({
  kind,
  title,
  value,
  onChange,
}: {
  kind: "in" | "out";
  title: string;
  value: AudioFade;
  onChange: (next: AudioFade) => void;
}) {
  const [showFineTune, setShowFineTune] = useState(false);

  const durationMs = Math.max(0, Math.round(value.durationMs));
  const overlapMs = Math.min(durationMs, Math.max(0, Math.round(value.overlapMs)));

  function pickDuration(nextDur: number) {
    const clamped = Math.max(0, Math.min(MAX_FADE_MS, Math.round(nextDur)));
    // Keep the user's current placement ratio (default Balanced 50/50 when enabling).
    const ratio = durationMs > 0 ? overlapMs / durationMs : 0.5;
    const nextOverlap =
      clamped === 0 ? 0 : Math.round((clamped * ratio) / FADE_STEP_MS) * FADE_STEP_MS;
    onChange({ durationMs: clamped, overlapMs: Math.min(clamped, nextOverlap) });
  }

  const placements =
    kind === "in"
      ? [
          { id: "before", label: "Before voice", overlap: 0 },
          { id: "balanced", label: "Balanced", overlap: Math.round(durationMs / 2) },
          { id: "over", label: "Over voice", overlap: durationMs },
        ]
      : [
          { id: "over", label: "Over voice", overlap: durationMs },
          { id: "balanced", label: "Balanced", overlap: Math.round(durationMs / 2) },
          { id: "after", label: "After voice", overlap: 0 },
        ];

  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
      <div className="flex items-center justify-between gap-2">
        <Eyebrow>{title}</Eyebrow>
        {durationMs > 0 && (
          <span className="text-xs font-medium tabular-nums text-emerald">
            {formatSec(durationMs)}
          </span>
        )}
      </div>

      {/* Step 1: simple one-tap strength picker */}
      <div className="grid grid-cols-4 gap-1.5">
        {STRENGTH_PRESETS.map((preset) => {
          const active = durationMs === preset.ms;
          return (
            <button
              key={preset.ms}
              type="button"
              onClick={() => pickDuration(preset.ms)}
              className={cn(
                "flex flex-col items-center justify-center rounded-lg border py-1.5 text-xs transition-colors",
                active
                  ? "border-emerald/60 bg-emerald/15 text-fg"
                  : "border-border bg-surface-2 text-muted hover:text-fg",
              )}
            >
              <span className="font-medium">{preset.label}</span>
              {preset.sub && <span className="text-[10px] tabular-nums text-faint">{preset.sub}</span>}
            </button>
          );
        })}
      </div>

      {/* Step 2: plain-English placement choice */}
      {durationMs > 0 && (
        <div className="space-y-2.5 pt-0.5">
          <div className="space-y-1.5">
            <span className="text-[11px] text-muted">Where should it fade?</span>
            <div className="grid grid-cols-3 gap-1.5">
              {placements.map((opt) => {
                const active = Math.abs(overlapMs - opt.overlap) <= 25;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ durationMs, overlapMs: opt.overlap })}
                    className={cn(
                      "rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors",
                      active
                        ? "border-gold/60 bg-gold/12 text-gold"
                        : "border-border bg-surface-2 text-muted hover:text-fg",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <SimpleFadeBar kind={kind} durationMs={durationMs} overlapMs={overlapMs} />
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-muted">
        {plainSummary(kind, durationMs, overlapMs)}
      </p>

      {/* Optional exact sliders tucked neatly out of the way */}
      {durationMs > 0 && (
        <div className="border-t border-border/70 pt-2">
          <button
            type="button"
            onClick={() => setShowFineTune((v) => !v)}
            className="flex w-full items-center justify-between text-[11px] text-faint transition-colors hover:text-fg"
          >
            <span>Fine-tune exact timing</span>
            <span>{showFineTune ? "Hide" : "Adjust"}</span>
          </button>

          {showFineTune && (
            <div className="mt-3 space-y-3">
              <Slider
                label="Total length"
                value={durationMs}
                min={0}
                max={MAX_FADE_MS}
                step={FADE_STEP_MS}
                suffix=" ms"
                onChange={pickDuration}
              />
              <Slider
                label="Part over the voice"
                value={overlapMs}
                min={0}
                max={durationMs}
                step={Math.min(FADE_STEP_MS, durationMs)}
                suffix=" ms"
                onChange={(nextOverlap) => onChange({ durationMs, overlapMs: nextOverlap })}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Beginner-friendly fade-in and fade-out controls with optional exact sliders. */
export function FadeControls({
  value,
  onChange,
}: {
  value: AudioFadeConfig;
  onChange: (patch: Partial<AudioFadeConfig>) => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-xs leading-relaxed text-muted">
        Soften the start and end of your video so the recitation never cuts in or out abruptly.
      </p>
      <SingleFadeCard
        kind="in"
        title="Fade in (start)"
        value={value.fadeIn}
        onChange={(fadeIn) => onChange({ fadeIn })}
      />
      <SingleFadeCard
        kind="out"
        title="Fade out (end)"
        value={value.fadeOut}
        onChange={(fadeOut) => onChange({ fadeOut })}
      />
    </div>
  );
}
