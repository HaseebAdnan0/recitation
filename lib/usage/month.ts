export const SECONDS_PER_MINUTE = 60;

/** The current month, UTC, e.g. "2026-12". */
export function currentMonth(): string {
  return new Date().toISOString().slice(0, "2026-12".length);
}
