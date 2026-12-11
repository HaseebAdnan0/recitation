"use client";

import { useState } from "react";
import { BackgroundPanel } from "@/components/studio/BackgroundPanel";
import { Button } from "@/components/ui/Button";
import { Eyebrow, Segmented } from "@/components/ui/controls";
import { useStudio } from "@/lib/store";
import type { BackgroundAsset } from "@/lib/types";

type Scope = "video" | "ayah" | "onward";

const SCOPES: Array<{ value: Scope; label: React.ReactNode }> = [
  { value: "video", label: <span className="text-sm">Whole video</span> },
  { value: "ayah", label: <span className="text-sm">This ayah</span> },
  { value: "onward", label: <span className="text-sm">From here on</span> },
];

/** The video's background, and other backgrounds for some of its ayahs. */
export function BackgroundSection() {
  const { background, aspectRatio } = useStudio((s) => s.config);
  const segments = useStudio((s) => s.segments);
  const selectedId = useStudio((s) => s.selectedSegmentId);
  const setBackground = useStudio((s) => s.setBackground);
  const setSegmentBackground = useStudio((s) => s.setSegmentBackground);
  const [chosenScope, setScope] = useState<Scope>("video");

  const scope = segments.length > 1 ? chosenScope : "video";
  const selectedIndex = Math.max(0, segments.findIndex(({ id }) => id === selectedId));
  const selected = segments[selectedIndex];
  const scoped = scope === "onward" ? segments.slice(selectedIndex) : segments.slice(selectedIndex, selectedIndex + 1);
  const toReset = (scope === "video" ? segments : scoped).filter((segment) => segment.background);

  const idsOf = (list: typeof segments) => list.map(({ id }) => id);

  function choose(chosen: BackgroundAsset | null) {
    if (scope === "video") setBackground(chosen);
    else setSegmentBackground(idsOf(scoped), chosen);
  }

  return (
    <div className="space-y-3">
      <Eyebrow>Background</Eyebrow>
      {segments.length > 1 && (
        <>
          <Segmented options={SCOPES} value={scope} onChange={setScope} />
          <p className="text-xs text-muted">
            {scope === "video"
              ? "To use several, choose This ayah or From here on."
              : `Choose a video or photo, or import your own, for ayah ${selected.verseKey}${scope === "onward" ? " and everything after it" : ""}. Click another ayah on the timeline to change which.`}
          </p>
        </>
      )}
      {toReset.length > 0 && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-xs text-muted">
          <span>
            {toReset.length === 1
              ? `Ayah ${toReset[0].verseKey} has its own background.`
              : `${toReset.length} ayahs have their own background.`}
          </span>
          <Button size="sm" variant="ghost" onClick={() => setSegmentBackground(idsOf(toReset), null)}>
            Reset
          </Button>
        </div>
      )}
      <BackgroundPanel
        aspectRatio={aspectRatio}
        value={scope === "video" ? background : (selected?.background ?? background)}
        onChange={choose}
      />
    </div>
  );
}
