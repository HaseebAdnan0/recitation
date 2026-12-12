// ─────────────────────────────────────────────────────────────────────────
// Clips from a salah recording. It also holds takbir, Al-Fatihah, ruku and
// silence, so the recitation is first parted into unbroken stretches, and each
// ayah counts as one word so that no clip can start or end inside it.
// Pure + unit-testable.
// ─────────────────────────────────────────────────────────────────────────

import { wasRecited } from "@/lib/clips/cover-recording";
import type { FeatureTrack } from "@/lib/clips/features";
import { buildCuts, findClips, type Clip, type ClipLength, type ClipSource } from "@/lib/clips/score";
import type { AyahStops } from "@/lib/quran/waqf";
import type { RecitedPassage, VerseTiming } from "@/lib/types";

/** A clip length that keeps each recitation uncut. */
export const WHOLE_RECITATION: ClipLength = { minSec: 0, maxSec: Infinity };

const FATIHAH = 1;
/** Longer than any breath between ayahs, shorter than a ruku and what follows it. */
const MAX_PAUSE_MS = 10_000;
const SALAH_CLIP_COUNT = 12;

/** Whether an ayah was said in one go. A missed word is timed over the silence it fell in. */
function isUnbroken({ startMs, words = [] }: VerseTiming): boolean {
  return words.every(([, fromMs, toMs], i) => {
    const previousEndMs = words[i - 1]?.[2] ?? startMs;
    return toMs - fromMs <= MAX_PAUSE_MS && fromMs - previousEndMs <= MAX_PAUSE_MS;
  });
}

function followsOn(previous: VerseTiming, next: VerseTiming): boolean {
  const isRepeatOrNext = next.number === previous.number || next.number === previous.number + 1;
  return isRepeatOrNext && next.startMs - previous.endMs <= MAX_PAUSE_MS;
}

/** The whole ayahs recited without a break, in order: at least one stretch for each rakah. */
export function salahStretches(passages: RecitedPassage[], { withFatihah }: { withFatihah: boolean }): RecitedPassage[] {
  return passages
    .filter(({ surah }) => withFatihah || surah !== FATIHAH)
    .flatMap(({ surah, verses }) => {
      const stretches: VerseTiming[][] = [];
      let previous: VerseTiming | null = null;
      for (const verse of [...verses].sort((a, b) => a.startMs - b.startMs)) {
        if (!wasRecited(verse) || !isUnbroken(verse)) {
          previous = null;
          continue;
        }
        if (previous && followsOn(previous, verse)) stretches.at(-1)!.push(verse);
        else stretches.push([verse]);
        previous = verse;
      }
      return stretches.map((stretch) => ({
        surah,
        fromAyah: stretch[0].number,
        toAyah: stretch[stretch.length - 1].number,
        verses: stretch,
      }));
    });
}

/** Each ayah as one word, so clips start and end only between ayahs. */
export function wholeAyahs({ surah, verses }: Pick<RecitedPassage, "surah" | "verses">, ayahs: AyahStops[]): ClipSource {
  return {
    surah,
    verses: verses.map((verse) => ({ ...verse, words: [[1, verse.startMs, verse.endMs]] })),
    stops: ayahs.map(({ number, words }) => ({ number, words: [{ position: 1, stopMark: words?.at(-1)?.stopMark }] })),
  };
}

function wholeClip({ surah, verses, stops }: ClipSource, source: number): Clip {
  const cuts = buildCuts(verses, stops);
  return {
    surah,
    source,
    startMs: verses[0].startMs,
    endMs: verses[verses.length - 1].endMs,
    passage: { fromAyah: verses[0].number, toAyah: verses[verses.length - 1].number },
    score: 1,
    start: cuts[0].verdict,
    end: cuts[cuts.length - 1].verdict,
  };
}

/** Clips of whole ayahs, strongest first, or every stretch uncut in the order recited. */
export function findSalahClips({
  stretches,
  stops,
  track,
  length,
}: {
  stretches: RecitedPassage[];
  /** Each surah's ayahs with their pause signs. */
  stops: ReadonlyMap<number, AyahStops[]>;
  track: FeatureTrack;
  length: ClipLength;
}): Clip[] {
  const passages = stretches.map((stretch) => wholeAyahs(stretch, stops.get(stretch.surah) ?? []));
  if (length === WHOLE_RECITATION) return passages.map(wholeClip);
  return findClips({ passages, track, length, count: SALAH_CLIP_COUNT });
}
