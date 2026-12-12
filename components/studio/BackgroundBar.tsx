"use client";

import { BackgroundThumb } from "@/components/studio/BackgroundThumb";
import { LoopButton } from "@/components/studio/LoopButton";
import { useStudio } from "@/lib/store";
import type { BackgroundClip } from "@/lib/types";

const BUTTON =
  "rounded-lg border border-border bg-surface-2 px-2 py-1 text-[13px] text-muted hover:text-fg disabled:opacity-35";

/** Actions for the background selected on the timeline. */
export function BackgroundBar({ clip }: { clip: BackgroundClip }) {
  const backgrounds = useStudio((s) => s.config.backgrounds);
  const moveBackground = useStudio((s) => s.moveBackground);
  const duplicateBackground = useStudio((s) => s.duplicateBackground);
  const removeBackgrounds = useStudio((s) => s.removeBackgrounds);
  const index = backgrounds.indexOf(clip);

  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2.5">
      <BackgroundThumb background={clip.background} className="h-10 w-16 rounded-md" />
      <div dir="ltr" className="ms-auto flex flex-wrap items-center gap-1.5">
        <LoopButton />
        <button
          type="button"
          onClick={() => moveBackground(clip.id, index - 1)}
          disabled={index === 0}
          aria-label="Move background earlier"
          className={BUTTON}
        >
          ←
        </button>
        <button
          type="button"
          onClick={() => moveBackground(clip.id, index + 1)}
          disabled={index === backgrounds.length - 1}
          aria-label="Move background later"
          className={BUTTON}
        >
          →
        </button>
        <button type="button" onClick={() => duplicateBackground(clip.id)} title="Ctrl+D" className={BUTTON}>
          Duplicate
        </button>
        <button
          type="button"
          onClick={() => removeBackgrounds([clip.id])}
          title="Delete"
          className="rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1 text-[13px] text-red-300 hover:bg-red-500/20"
        >
          Remove
        </button>
      </div>
    </div>
  );
}
