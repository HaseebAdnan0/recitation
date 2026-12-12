import type { AlignmentWord, VerseTiming } from "@/lib/types";

/** Nobody recites faster than this; an ayah timed shorter was never recited. */
const MIN_MS_PER_WORD = 150;

export function wasRecited({ startMs, endMs, words }: VerseTiming): boolean {
  return endMs - startMs >= MIN_MS_PER_WORD * Math.max(1, words?.length ?? 1);
}

/**
 * Detected ayahs leave gaps wherever the reciter pauses or repeats a phrase.
 * Extend them to meet, so the whole recording plays from start to finish. Each
 * ayah takes over at the first word heard after the one before it ends, since
 * a repeat is usually of the ayah coming up.
 */
export function coverRecording(timings: VerseTiming[], heard: AlignmentWord[], durationMs: number): VerseTiming[] {
  const ayahs = timings.filter(wasRecited).sort((a, b) => a.startMs - b.startMs);
  const starts = ayahs.map(({ startMs }, i) => {
    if (i === 0) return 0;
    const previousEndMs = ayahs[i - 1].endMs;
    const firstHeard = heard.find((word) => word.startMs >= previousEndMs);
    return Math.min(startMs, firstHeard?.startMs ?? startMs);
  });
  return ayahs.map((ayah, i) => ({ ...ayah, startMs: starts[i], endMs: starts[i + 1] ?? Math.max(durationMs, ayah.endMs) }));
}
