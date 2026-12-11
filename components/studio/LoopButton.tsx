"use client";

import { useStudio } from "@/lib/store";
import { cn } from "@/lib/utils";

/** Whether the backgrounds start over until the video ends. */
export function LoopButton() {
  const isLooped = useStudio((s) => s.config.loopBackgrounds);
  const updateConfig = useStudio((s) => s.updateConfig);
  return (
    <button
      type="button"
      aria-pressed={isLooped}
      onClick={() => updateConfig({ loopBackgrounds: !isLooped })}
      title={isLooped ? "Backgrounds repeat until the video ends" : "The last background stays until the video ends"}
      className={cn(
        "flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[13px] transition-colors",
        isLooped ? "border-emerald/50 bg-emerald/10 text-emerald" : "border-border bg-surface-2 text-muted hover:text-fg",
      )}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="m17 2 4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3" />
      </svg>
      Loop
    </button>
  );
}
