"use client";

import { BackgroundPanel } from "@/components/studio/BackgroundPanel";
import { BackgroundThumb } from "@/components/studio/BackgroundThumb";
import { LoopButton } from "@/components/studio/LoopButton";
import { Eyebrow } from "@/components/ui/controls";
import { isSameBackground } from "@/lib/render/backgrounds";
import { useStudio } from "@/lib/store";
import { cn } from "@/lib/utils";

export const BACKGROUND_SECTION_ID = "studio-backgrounds";

/** The backgrounds in the video, and where to find more. */
export function BackgroundSection() {
  const { backgrounds, aspectRatio } = useStudio((s) => s.config);
  const selectedId = useStudio((s) => s.selectedBackgroundId);
  const selectBackground = useStudio((s) => s.selectBackground);
  const addBackground = useStudio((s) => s.addBackground);
  const removeBackgrounds = useStudio((s) => s.removeBackgrounds);

  return (
    <div id={BACKGROUND_SECTION_ID} className="space-y-3">
      <div className="flex min-h-8 items-center justify-between">
        <Eyebrow>Background</Eyebrow>
        {backgrounds.length > 0 && <LoopButton />}
      </div>
      {backgrounds.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {backgrounds.map(({ id, background }, i) => (
            <li key={id} className="relative">
              <button
                type="button"
                onClick={() => selectBackground(id)}
                aria-label={`Select background ${i + 1}`}
                className={cn(
                  "block h-14 w-14 overflow-hidden rounded-lg border-2",
                  id === selectedId ? "border-gold" : "border-emerald/60",
                )}
              >
                <BackgroundThumb background={background} className="h-full w-full" />
                <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 text-xs tabular-nums text-white">
                  {i + 1}
                </span>
              </button>
              <button
                type="button"
                onClick={() => removeBackgrounds([id])}
                aria-label={`Remove background ${i + 1}`}
                className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full border border-border bg-surface-2 text-xs text-fg hover:bg-red-500"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <BackgroundPanel
        aspectRatio={aspectRatio}
        clips={backgrounds}
        onAdd={addBackground}
        onRemove={(asset) =>
          removeBackgrounds(backgrounds.filter((clip) => isSameBackground(clip.background, asset)).map(({ id }) => id))
        }
      />
    </div>
  );
}
