"use client";

import type { AudioFade, AudioFadeConfig } from "@/lib/types";
import { Eyebrow, Slider } from "@/components/ui/controls";
import { cn } from "@/lib/utils";

const MAX_FADE_MS = 3000;
const FADE_STEP_MS = 50;
const DURATION_PRESETS = [0, 400, 800, 1500];

function FadeRampVisual({
  kind,
  durationMs,
  overlapMs,
}: {
  kind: "in" | "out";
  durationMs: number;
  overlapMs: number;
}) {
  if (durationMs <= 0) {
    return (
      <div className="flex h-12 items-center justify-center rounded-lg border border-border bg-bg/60 text-[11px] text-faint">
        No fade (instant {kind === "in" ? "start" : "end"})
      </div>
    );
  }
  const outsidePct = Math.round(((durationMs - overlapMs) / durationMs) * 100);
  const overlapPct = 100 - outsidePct;
  // Boundary x-position (0..100) where recitation starts (fade-in) or ends (fade-out).
  const cutX = kind === "in" ? outsidePct : overlapPct;

  return (
    <div className="space-y-1.5">
      <div className="relative h-12 overflow-hidden rounded-lg border border-border bg-bg/80">
        {/* Shaded empty/pre-speech vs overlapping recitation regions */}
        <div
          className="absolute inset-y-0 left-0 bg-white/[0.04]"
          style={{ width: `${cutX}%` }}
        />
        <div
          className="absolute inset-y-0 right-0 bg-emerald/10"
          style={{ width: `${100 - cutX}%` }}
        />
        {/* Fade envelope ramp */}
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          {kind === "in" ? (
            <>
              <polygon points="0,40 100,4 100,40" fill="rgba(16, 185, 129, 0.16)" />
              <line x1="0" y1="40" x2="100" y2="4" stroke="#34d399" strokeWidth="1.5" />
            </>
          ) : (
            <>
              <polygon points="0,4 100,40 0,40" fill="rgba(212, 175, 55, 0.16)" />
              <line x1="0" y1="4" x2="100" y2="40" stroke="#e5c158" strokeWidth="1.5" />
            </>
          )}
          <line
            x1={cutX}
            y1="0"
            x2={cutX}
            y2="40"
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
        </svg>
        <div className="pointer-events-none absolute inset-x-2 bottom-1 flex justify-between text-[10px] text-muted">
          <span>{kind === "in" ? "Before speech" : "Over speech"}</span>
          <span>{kind === "in" ? "Over speech" : "After speech"}</span>
        </div>
      </div>
      <div className="flex items-center justify-between text-[11px] tabular-nums text-muted">
        <span>
          {kind === "in"
            ? `${durationMs - overlapMs} ms empty audio`
            : `${overlapMs} ms over recitation`}
        </span>
        <span>
          {kind === "in"
            ? `${overlapMs} ms over recitation`
            : `${durationMs - overlapMs} ms trailing audio`}
        </span>
      </div>
    </div>
  );
}

function SingleFadeEditor({
  kind,
  label,
  value,
  onChange,
}: {
  kind: "in" | "out";
  label: string;
  value: AudioFade;
  onChange: (next: AudioFade) => void;
}) {
  const durationMs = Math.max(0, Math.round(value.durationMs));
  const overlapMs = Math.min(durationMs, Math.max(0, Math.round(value.overlapMs)));

  function setDuration(nextDur: number) {
    const clamped = Math.max(0, Math.min(MAX_FADE_MS, Math.round(nextDur)));
    // Preserve the user's overlap ratio when changing duration (default 50/50 split when enabling).
    const ratio = durationMs > 0 ? overlapMs / durationMs : 0.5;
    const nextOverlap =
      clamped === 0
        ? 0
        : Math.round((clamped * ratio) / FADE_STEP_MS) * FADE_STEP_MS;
    onChange({ durationMs: clamped, overlapMs: Math.min(clamped, nextOverlap) });
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
      <div className="flex items-center justify-between gap-2">
        <Eyebrow>{label}</Eyebrow>
        <div className="flex items-center gap-1">
          {DURATION_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setDuration(preset)}
              className={cn(
                "rounded-md border px-1.5 py-0.5 text-[11px] tabular-nums transition-colors",
                durationMs === preset
                  ? "border-emerald/60 bg-emerald/15 text-emerald"
                  : "border-border bg-surface-2 text-muted hover:text-fg",
              )}
            >
              {preset === 0 ? "Off" : preset >= 1000 ? `${preset / 1000}s` : `${preset}ms`}
            </button>
          ))}
        </div>
      </div>

      <Slider
        label="Total duration"
        value={durationMs}
        min={0}
        max={MAX_FADE_MS}
        step={FADE_STEP_MS}
        suffix=" ms"
        onChange={setDuration}
      />

      {durationMs > 0 && (
        <>
          <Slider
            label="Overlap with recitation"
            value={overlapMs}
            min={0}
            max={durationMs}
            step={Math.min(FADE_STEP_MS, durationMs)}
            suffix=" ms"
            onChange={(nextOverlap) => onChange({ durationMs, overlapMs: nextOverlap })}
          />

          <div className="grid grid-cols-3 gap-1.5">
            {[
              { label: kind === "in" ? "Before only" : "After only", overlap: 0 },
              { label: "Split 50/50", overlap: Math.round(durationMs / 2) },
              { label: "Over speech", overlap: durationMs },
            ].map((opt) => {
              const active = Math.abs(overlapMs - opt.overlap) <= 10;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onChange({ durationMs, overlapMs: opt.overlap })}
                  className={cn(
                    "rounded-lg border px-2 py-1 text-[11px] transition-colors",
                    active
                      ? "border-gold/60 bg-gold/10 text-gold"
                      : "border-border bg-surface-2 text-muted hover:text-fg",
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </>
      )}

      <FadeRampVisual kind={kind} durationMs={durationMs} overlapMs={overlapMs} />
    </div>
  );
}

/** Fade in and fade out controls with adjustable empty-audio vs recitation overlap. */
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
        Control how much of each fade sits on empty audio before or after speech, and how much
        overlaps the recitation.
      </p>
      <SingleFadeEditor
        kind="in"
        label="Fade in"
        value={value.fadeIn}
        onChange={(fadeIn) => onChange({ fadeIn })}
      />
      <SingleFadeEditor
        kind="out"
        label="Fade out"
        value={value.fadeOut}
        onChange={(fadeOut) => onChange({ fadeOut })}
      />
    </div>
  );
}
