import { describe, expect, it } from "vitest";
import { HOP_SEC, type FeatureTrack } from "@/lib/clips/features";
import { findSalahClips, salahStretches, WHOLE_RECITATION } from "@/lib/clips/salah";
import type { AyahStops } from "@/lib/quran/waqf";
import type { RecitedPassage, VerseTiming } from "@/lib/types";

const AYAH_MS = 8000;
const WORD_MS = 2000;
const WORDS = [1, 2, 3, 4];

function ayah(surah: number, number: number, startMs: number): VerseTiming {
  return {
    verseKey: `${surah}:${number}`,
    number,
    startMs,
    endMs: startMs + AYAH_MS,
    words: WORDS.map((w) => [w, startMs + (w - 1) * WORD_MS, startMs + w * WORD_MS]),
  };
}

function passage(surah: number, from: number, count: number, startMs: number): RecitedPassage {
  const verses = Array.from({ length: count }, (_, i) => ayah(surah, from + i, startMs + i * AYAH_MS));
  return { surah, fromAyah: from, toAyah: from + count - 1, verses };
}

/** Ten ayahs with a pause sign in the middle of each; ayah 3 ends with لا. */
const STOPS: AyahStops[] = Array.from({ length: 10 }, (_, i) => ({
  number: i + 1,
  words: WORDS.map((position) => ({
    position,
    stopMark: position === 2 ? "jaiz" : position === 4 && i + 1 === 3 ? "la" : undefined,
  })),
}));

const FRAMES = Math.ceil(300 / HOP_SEC);
const TRACK: FeatureTrack = {
  hopSec: HOP_SEC,
  loudnessDb: new Float32Array(FRAMES).fill(-20),
  pitch: new Float32Array(FRAMES).fill(20),
};

const spans = (passages: RecitedPassage[]) => passages.map(({ surah, fromAyah, toAyah }) => [surah, fromAyah, toAyah]);

describe("salahStretches", () => {
  it("leaves out Al-Fatihah unless asked", () => {
    const recited = [passage(1, 1, 7, 0), passage(2, 1, 5, 60_000)];
    expect(spans(salahStretches(recited, { withFatihah: false }))).toEqual([[2, 1, 5]]);
    expect(salahStretches(recited, { withFatihah: true })).toHaveLength(2);
  });

  it("parts the rakahs at a ruku", () => {
    const verses = [...passage(2, 1, 3, 0).verses, ...passage(2, 4, 3, 90_000).verses];
    const recited = { surah: 2, fromAyah: 1, toAyah: 6, verses };
    expect(spans(salahStretches([recited], { withFatihah: false }))).toEqual([[2, 1, 3], [2, 4, 6]]);
  });

  it("drops an ayah timed over a long silence, and one never recited", () => {
    const recited = passage(2, 1, 5, 0);
    const [, second, , fourth] = recited.verses;
    second.words = [[1, second.startMs, second.startMs + 500], [2, second.startMs + 15_000, second.startMs + 15_500]];
    fourth.endMs = fourth.startMs + 1;
    expect(spans(salahStretches([recited], { withFatihah: false }))).toEqual([[2, 1, 1], [2, 3, 3], [2, 5, 5]]);
  });
});

describe("findSalahClips", () => {
  const stops = new Map([[2, STOPS]]);

  it("holds only whole ayahs and never stops at a لا", () => {
    const clips = findSalahClips({ stretches: [passage(2, 1, 10, 0)], stops, track: TRACK, length: { minSec: 15, maxSec: 30 } });
    expect(clips.length).toBeGreaterThan(1);
    for (const { startMs, endMs, passage: range } of clips) {
      expect(startMs % AYAH_MS).toBe(0);
      expect(endMs % AYAH_MS).toBe(0);
      expect(range.startWord).toBeUndefined();
      expect(range.endWord).toBeUndefined();
      expect(range.toAyah).not.toBe(3);
      expect(range.fromAyah).not.toBe(4);
    }
  });

  it("keeps every recitation uncut when asked for the whole", () => {
    const stretches = [passage(2, 1, 3, 0), passage(2, 4, 4, 90_000)];
    const clips = findSalahClips({ stretches, stops, track: TRACK, length: WHOLE_RECITATION });
    expect(clips.map(({ startMs, endMs, source }) => [startMs, endMs, source])).toEqual([
      [0, 24_000, 0],
      [90_000, 122_000, 1],
    ]);
  });
});
