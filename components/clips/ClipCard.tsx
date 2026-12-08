"use client";

import type { SurahMeta } from "@/lib/types";
import { MEASURE_LABEL, type Clip } from "@/lib/clips/score";
import { cn, formatDuration } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Modal";
import { SEVERITY_TONE } from "@/components/passage/severity";

function passageLabel(surah: SurahMeta, clip: Clip): string {
  const { fromAyah, toAyah, startWord, endWord } = clip.passage;
  const from = startWord ? `${fromAyah} (from word ${startWord})` : `${fromAyah}`;
  const to = endWord ? `${toAyah} (to word ${endWord})` : `${toAyah}`;
  return fromAyah === toAyah && !startWord && !endWord
    ? `${surah.nameSimple} ${fromAyah}`
    : `${surah.nameSimple} ${from} – ${to}`;
}

/** One suggested clip: where it sits, why it scored, and its actions. */
export function ClipCard({
  rank,
  clip,
  surah,
  playing,
  opening,
  onPreview,
  onOpen,
}: {
  rank: number;
  clip: Clip;
  surah: SurahMeta;
  playing: boolean;
  opening: boolean;
  onPreview: () => void;
  onOpen: () => void;
}) {
  const softEdges = [clip.start, clip.end].filter((v) => v.severity === "soft");

  return (
    <article className="card space-y-3 p-4">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-display text-lg text-gold">#{rank}</span>
        <span className="text-sm text-fg">{passageLabel(surah, clip)}</span>
        <span className="ml-auto text-xs text-muted">
          {formatDuration(clip.startMs)} – {formatDuration(clip.endMs)} ·{" "}
          {Math.round((clip.endMs - clip.startMs) / 1000)}s
        </span>
      </header>

      <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" aria-label="Score">
        <div className="h-full rounded-full bg-emerald" style={{ width: `${Math.round(clip.score * 100)}%` }} />
      </div>

      {clip.highlights.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {clip.highlights.map((measure) => (
            <li key={measure} className="rounded-full border border-emerald/30 px-2.5 py-0.5 text-xs text-emerald">
              {MEASURE_LABEL[measure]}
            </li>
          ))}
        </ul>
      )}

      {softEdges.map((verdict) => (
        <p key={verdict.message} className={cn("rounded-lg border px-3 py-1.5 text-xs", SEVERITY_TONE.soft)}>
          {verdict.message}
        </p>
      ))}

      <div className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={onPreview}>
          {playing ? "Stop" : "Preview"}
        </Button>
        <Button size="sm" variant="gold" onClick={onOpen} disabled={opening}>
          {opening && <Spinner />}
          Open in Studio
        </Button>
      </div>
    </article>
  );
}
