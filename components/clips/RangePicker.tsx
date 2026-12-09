"use client";

import type { RangeMode, TimeRange } from "@/lib/clips/ranges";
import { Eyebrow, Segmented } from "@/components/ui/controls";
import { TimestampInput } from "@/components/ui/TimestampInput";

const MODE_OPTIONS: Array<{ value: RangeMode; label: string }> = [
  { value: "all", label: "Whole recording" },
  { value: "only", label: "Only these parts" },
  { value: "skip", label: "Skip these parts" },
];
/** A new part starts one minute long. */
const NEW_RANGE_MS = 60_000;

/** Choose which parts of the recording clips may come from. */
export function RangePicker({
  mode,
  ranges,
  onModeChange,
  onRangesChange,
}: {
  mode: RangeMode;
  ranges: TimeRange[];
  onModeChange: (mode: RangeMode) => void;
  onRangesChange: (ranges: TimeRange[]) => void;
}) {
  function update(index: number, patch: Partial<TimeRange>) {
    onRangesChange(ranges.map((range, i) => (i === index ? { ...range, ...patch } : range)));
  }

  function add() {
    const startMs = ranges.length ? ranges[ranges.length - 1].endMs : 0;
    onRangesChange([...ranges, { startMs, endMs: startMs + NEW_RANGE_MS }]);
  }

  function chooseMode(next: RangeMode) {
    onModeChange(next);
    if (next !== "all" && ranges.length === 0) add();
  }

  return (
    <div className="space-y-2">
      <Eyebrow>Search in</Eyebrow>
      <Segmented options={MODE_OPTIONS} value={mode} onChange={chooseMode} />
      {mode !== "all" && (
        <div className="space-y-2 pt-1">
          {ranges.map((range, index) => (
            <div key={index} className="flex items-center gap-2 text-xs text-muted">
              <TimestampInput
                label="Part start"
                valueMs={range.startMs}
                onChange={(startMs) => update(index, { startMs })}
              />
              to
              <TimestampInput
                label="Part end"
                valueMs={range.endMs}
                onChange={(endMs) => update(index, { endMs })}
              />
              {range.endMs <= range.startMs && <span className="text-red-300">Set the end after the start</span>}
              <button
                type="button"
                onClick={() => onRangesChange(ranges.filter((_, i) => i !== index))}
                aria-label="Remove this part"
                className="ml-auto rounded-md p-1 text-muted transition-colors hover:text-fg"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}
          <button type="button" onClick={add} className="text-xs text-emerald transition-colors hover:text-fg">
            Add a part
          </button>
        </div>
      )}
    </div>
  );
}
