"use client";

import { WHOLE_RECITATION } from "@/lib/clips/salah";
import type { ClipLength } from "@/lib/clips/score";
import { clamp } from "@/lib/utils";
import { Eyebrow, Segmented } from "@/components/ui/controls";

type PresetKey = "short" | "medium" | "long" | "superLong";

const PRESETS: Record<PresetKey, ClipLength> = {
  short: { minSec: 15, maxSec: 30 },
  medium: { minSec: 30, maxSec: 60 },
  long: { minSec: 60, maxSec: 90 },
  superLong: { minSec: 90, maxSec: 180 },
};
const PRESET_LABEL: Record<PresetKey, string> = {
  short: "Short",
  medium: "Medium",
  long: "Long",
  superLong: "Super long",
};
const PRESET_KEYS = Object.keys(PRESETS) as PresetKey[];
const OPTIONS = PRESET_KEYS.map((value) => ({
  value: value as PresetKey | "whole" | "custom",
  label: PRESET_LABEL[value],
  sub: `${PRESETS[value].minSec} to ${PRESETS[value].maxSec}s`,
}));

const WHOLE_OPTION = { value: "whole" as const, label: "Whole", sub: "recitation" };

const SHORTEST_SEC = 3;
const LONGEST_SEC = 600;
/** Smallest gap between the two bounds; tighter ranges rarely fit a sound stop. */
const MIN_SPREAD_SEC = 5;

export const DEFAULT_CLIP_LENGTH = PRESETS.medium;

function SecondsInput({ label, value, onCommit }: { label: string; value: number; onCommit: (sec: number) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-muted">
      {label}
      <input
        key={value}
        type="number"
        min={SHORTEST_SEC}
        max={LONGEST_SEC}
        defaultValue={value}
        onBlur={(e) => onCommit(Number(e.target.value) || value)}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="w-20 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-fg outline-none"
      />
      s
    </label>
  );
}

/** Clip length as an editable range in seconds, with presets that fill it in. */
export function ClipLengthPicker({
  value,
  onChange,
  allowWhole = false,
}: {
  value: ClipLength;
  onChange: (length: ClipLength) => void;
  /** Offer each recitation uncut. */
  allowWhole?: boolean;
}) {
  const isWhole = value === WHOLE_RECITATION;
  const preset = PRESET_KEYS.find(
    (key) => PRESETS[key].minSec === value.minSec && PRESETS[key].maxSec === value.maxSec,
  );

  function commitMin(sec: number) {
    const minSec = clamp(sec, SHORTEST_SEC, LONGEST_SEC - MIN_SPREAD_SEC);
    onChange({ minSec, maxSec: Math.max(value.maxSec, minSec + MIN_SPREAD_SEC) });
  }

  function commitMax(sec: number) {
    const maxSec = clamp(sec, SHORTEST_SEC + MIN_SPREAD_SEC, LONGEST_SEC);
    onChange({ minSec: Math.min(value.minSec, maxSec - MIN_SPREAD_SEC), maxSec });
  }

  return (
    <div className="space-y-2">
      <Eyebrow>Clip length</Eyebrow>
      <Segmented
        options={allowWhole ? [...OPTIONS, WHOLE_OPTION] : OPTIONS}
        value={isWhole ? "whole" : (preset ?? "custom")}
        onChange={(key) => key !== "custom" && onChange(key === "whole" ? WHOLE_RECITATION : PRESETS[key])}
      />
      {!isWhole && (
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-xs text-faint">{preset ? "Or set your own range:" : "Custom length:"}</span>
          <SecondsInput label="From" value={value.minSec} onCommit={commitMin} />
          <SecondsInput label="To" value={value.maxSec} onCommit={commitMax} />
        </div>
      )}
    </div>
  );
}
