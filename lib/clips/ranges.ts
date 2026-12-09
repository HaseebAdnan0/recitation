// Which parts of a recording the clip finder may cut clips from: all of it,
// only chosen parts, or everything except chosen parts. Pure + unit-testable.

export type RangeMode = "all" | "only" | "skip";

export interface TimeRange {
  startMs: number;
  endMs: number;
}

const isValid = (range: TimeRange) => range.endMs > range.startMs;

/** True when a clip spanning `span` may be suggested under `mode`. */
export function spanAllowed(span: TimeRange, mode: RangeMode, ranges: TimeRange[]): boolean {
  const valid = ranges.filter(isValid);
  if (mode === "all" || valid.length === 0) return true;
  if (mode === "only") {
    return valid.some((range) => span.startMs >= range.startMs && span.endMs <= range.endMs);
  }
  return valid.every((range) => span.endMs <= range.startMs || span.startMs >= range.endMs);
}
