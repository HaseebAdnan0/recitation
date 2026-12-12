"use client";

import type { SurahMeta } from "@/lib/types";
import type { Clip } from "@/lib/clips/score";
import { cn, formatDuration } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { TimestampInput } from "@/components/ui/TimestampInput";
import { Spinner } from "@/components/ui/Modal";
import { SEVERITY_TONE } from "@/components/passage/severity";

/** The seek slider moves in hundredths of a second. */
const SEEK_STEP_MS = 10;

export interface TranslatedAyah {
  number: number;
  text: string;
}

function passageLabel(surah: SurahMeta, clip: Clip): string {
  const { fromAyah, toAyah, startWord, endWord } = clip.passage;
  const from = startWord ? `${fromAyah} (from word ${startWord})` : `${fromAyah}`;
  const to = endWord ? `${toAyah} (to word ${endWord})` : `${toAyah}`;
  return fromAyah === toAyah && !startWord && !endWord
    ? `${surah.nameSimple} ${fromAyah}`
    : `${surah.nameSimple} ${from} to ${to}`;
}

/** One suggested clip: where it sits, a player, its translation and its actions. */
export function ClipCard({
  rank,
  clip,
  surah,
  playing,
  positionMs,
  opening,
  selected,
  onToggleSelect,
  selectLabels = { on: "Selected to combine", off: "Select to combine" },
  translation,
  onAdjust,
  onPlay,
  onSeek,
  onOpen,
  share,
}: {
  rank: number;
  clip: Clip;
  surah: SurahMeta;
  playing: boolean;
  /** Playback position from the clip start. */
  positionMs: number;
  opening: boolean;
  /** Whether this clip is checked for combining with other clips. */
  selected?: boolean;
  onToggleSelect?: () => void;
  selectLabels?: { on: string; off: string };
  /** Null while the translation loads. */
  translation: TranslatedAyah[] | null;
  /** Left out where the edges must stay at ayah ends. */
  onAdjust?: (span: { startMs: number; endMs: number }) => void;
  onPlay: () => void;
  onSeek: (positionMs: number) => void;
  onOpen: () => void;
  /** A button that shares this clip. */
  share?: React.ReactNode;
}) {
  const softEdges = [clip.start, clip.end].filter((v) => v.severity === "soft");
  const durationMs = clip.endMs - clip.startMs;

  return (
    <article
      className={cn(
        "card space-y-3 p-4 transition-colors",
        selected && "border-emerald/60 bg-emerald/[0.04]",
      )}
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-display text-lg text-gold">{rank}</span>
        <span className="text-sm text-fg">{passageLabel(surah, clip)}</span>
        <span className="ml-auto text-xs text-muted tabular-nums">{(durationMs / 1000).toFixed(1)}s</span>
      </header>

      {onAdjust && (
        <div className="flex items-center gap-2 text-xs text-muted">
          <TimestampInput
            label="Clip start"
            valueMs={clip.startMs}
            onChange={(startMs) => onAdjust({ startMs, endMs: clip.endMs })}
          />
          to
          <TimestampInput
            label="Clip end"
            valueMs={clip.endMs}
            onChange={(endMs) => onAdjust({ startMs: clip.startMs, endMs })}
          />
        </div>
      )}

      <div className="flex items-center gap-3">
        <Button size="sm" variant="secondary" onClick={onPlay} className="w-16 justify-center">
          {playing ? "Pause" : "Play"}
        </Button>
        <input
          type="range"
          aria-label="Playback position"
          min={0}
          max={durationMs}
          step={SEEK_STEP_MS}
          value={Math.min(positionMs, durationMs)}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="h-1 min-w-0 flex-1 cursor-pointer accent-emerald"
        />
        <span className="w-20 shrink-0 text-right text-xs tabular-nums text-muted">
          {formatDuration(positionMs)} / {formatDuration(durationMs)}
        </span>
      </div>

      {softEdges.map((verdict) => (
        <p key={verdict.message} className={cn("rounded-lg border px-3 py-1.5 text-xs", SEVERITY_TONE.soft)}>
          {verdict.message}
        </p>
      ))}

      <details className="group rounded-lg border border-border">
        <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs text-muted transition-colors hover:text-fg">
          Translation
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="transition-transform group-open:rotate-180"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </summary>
        <div className="space-y-2 border-t border-border px-3 py-2.5 text-sm leading-relaxed text-fg">
          {translation === null ? (
            <span className="flex items-center gap-2 text-xs text-muted">
              <Spinner className="h-3.5 w-3.5" /> Loading
            </span>
          ) : (
            translation.map((ayah) => (
              <p key={ayah.number}>
                <span className="mr-2 text-xs text-gold">{ayah.number}</span>
                {ayah.text}
              </p>
            ))
          )}
        </div>
      </details>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="gold" onClick={onOpen} disabled={opening}>
          {opening && <Spinner />}
          Open in Studio
        </Button>
        {onToggleSelect && (
          <Button
            size="sm"
            variant={selected ? "emerald" : "secondary"}
            onClick={onToggleSelect}
          >
            {selected ? selectLabels.on : selectLabels.off}
          </Button>
        )}
        {share}
      </div>
    </article>
  );
}
