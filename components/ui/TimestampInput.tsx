"use client";

import { useState } from "react";
import { formatTimestamp, parseTimestamp } from "@/lib/utils";

/** Arrow keys move the time by one hundredth of a second; with Shift, a tenth. */
const STEP_MS = 10;
const BIG_STEP_MS = 100;

/** An editable time with hundredths of a second, e.g. "4:38.10". */
export function TimestampInput({
  label,
  valueMs,
  onChange,
}: {
  label: string;
  valueMs: number;
  onChange: (ms: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    const parsed = draft === null ? null : parseTimestamp(draft);
    setDraft(null);
    if (parsed !== null) onChange(parsed);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") commit();
    if (e.key === "Escape") setDraft(null);
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const current = (draft === null ? null : parseTimestamp(draft)) ?? valueMs;
    const step = e.shiftKey ? BIG_STEP_MS : STEP_MS;
    setDraft(null);
    onChange(Math.max(0, current + (e.key === "ArrowUp" ? step : -step)));
  }

  return (
    <input
      type="text"
      aria-label={label}
      title="Type a time, or use the up and down arrows to move by 0.01s"
      value={draft ?? formatTimestamp(valueMs)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={onKeyDown}
      className="w-24 rounded-lg border border-border bg-surface-2 px-2 py-1.5 text-center text-sm tabular-nums text-fg focus:border-emerald/60 focus:outline-none"
    />
  );
}
