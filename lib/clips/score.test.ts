import { describe, it, expect } from "vitest";
import type { VerseTiming, WaqfMark } from "@/lib/types";
import type { AyahStops } from "@/lib/quran/waqf";
import { HOP_SEC, type FeatureTrack } from "./features";
import { buildCuts, findClips, measureWindow } from "./score";

const WORD_MS = 1000;
const WORDS_PER_AYAH = 4;

/** Ten 4-word ayahs, one word per second; ayah 3 ends with لا. */
function recitation(): { verses: VerseTiming[]; stops: AyahStops[] } {
  const verses: VerseTiming[] = [];
  const stops: AyahStops[] = [];
  for (let ayah = 1; ayah <= 10; ayah++) {
    const base = (ayah - 1) * WORDS_PER_AYAH * WORD_MS;
    const words = Array.from({ length: WORDS_PER_AYAH }, (_, i) => i + 1);
    verses.push({
      verseKey: `1:${ayah}`,
      number: ayah,
      startMs: base,
      endMs: base + WORDS_PER_AYAH * WORD_MS,
      words: words.map((w) => [w, base + (w - 1) * WORD_MS, base + w * WORD_MS]),
    });
    const marks: Record<number, WaqfMark> = ayah === 3 ? { 4: "la" } : {};
    stops.push({ number: ayah, words: words.map((w) => ({ position: w, stopMark: marks[w] })) });
  }
  return { verses, stops };
}

/** Flat, quiet audio with a loud, wide-ranging stretch between two times. */
function track(totalSec: number, peak: { fromSec: number; toSec: number }): FeatureTrack {
  const frames = Math.ceil(totalSec / HOP_SEC);
  const loudnessDb = new Float32Array(frames);
  const pitch = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const t = i * HOP_SEC;
    const inPeak = t >= peak.fromSec && t < peak.toSec;
    loudnessDb[i] = inPeak ? -10 + 8 * Math.sin(t) : -30;
    pitch[i] = inPeak ? 20 + 6 * Math.sin(t / 2) : 20;
  }
  return { hopSec: HOP_SEC, loudnessDb, pitch };
}

describe("buildCuts", () => {
  it("lists the surah start and every word gap with its verdict", () => {
    const { verses, stops } = recitation();
    const cuts = buildCuts(verses, stops);
    expect(cuts).toHaveLength(1 + 10 * WORDS_PER_AYAH);
    expect(cuts[0]).toMatchObject({ ayah: 0, nextStartMs: 0, next: { ayah: 1, word: 1 } });
    const afterAyah3 = cuts.find((c) => c.ayah === 3 && c.word === 4)!;
    expect(afterAyah3.verdict.severity).toBe("high");
    const midAyah = cuts.find((c) => c.ayah === 2 && c.word === 2)!;
    expect(midAyah.verdict.severity).toBe("high");
  });
});

describe("measureWindow", () => {
  it("rates an expressive stretch above a flat one", () => {
    const audio = track(40, { fromSec: 20, toSec: 32 });
    const flat = measureWindow(audio, 0, 12000);
    const lively = measureWindow(audio, 20000, 32000);
    expect(lively.swell).toBeGreaterThan(flat.swell);
    expect(lively.range).toBeGreaterThan(flat.range);
    expect(flat.sustain).toBeGreaterThan(0.9);
  });
});

describe("findClips", () => {
  it("picks the expressive passage, cut at ayah ends, never on a لا", () => {
    const { verses, stops } = recitation();
    const clips = findClips({
      passages: [{ surah: 1, verses, stops }],
      track: track(40, { fromSec: 20, toSec: 32 }),
      length: { minSec: 8, maxSec: 12 },
      count: 2,
    });
    expect(clips.length).toBeGreaterThan(0);
    const best = clips[0];
    expect(best.startMs).toBeGreaterThanOrEqual(16000);
    expect(best.endMs).toBeLessThanOrEqual(36000);
    for (const clip of clips) {
      expect(clip.start.severity).not.toBe("high");
      expect(clip.end.severity).not.toBe("high");
      expect(clip.passage.toAyah).not.toBe(3);
    }
  });

  it("ranks clips across passages without crossing between them", () => {
    const { verses, stops } = recitation();
    const later = verses.map((v) => ({
      ...v,
      startMs: v.startMs + 40000,
      endMs: v.endMs + 40000,
      words: v.words!.map(([p, a, b]) => [p, a + 40000, b + 40000] as [number, number, number]),
    }));
    const clips = findClips({
      passages: [
        { surah: 1, verses, stops },
        { surah: 2, verses: later, stops },
      ],
      track: track(80, { fromSec: 60, toSec: 72 }),
      length: { minSec: 8, maxSec: 12 },
      count: 3,
    });
    expect(clips[0].surah).toBe(2);
    for (const clip of clips) {
      const crosses = clip.startMs < 40000 && clip.endMs > 40000;
      expect(crosses).toBe(false);
    }
  });

  it("returns nothing when no window fits the length", () => {
    const { verses, stops } = recitation();
    const clips = findClips({
      passages: [{ surah: 1, verses, stops }],
      track: track(40, { fromSec: 0, toSec: 1 }),
      length: { minSec: 100, maxSec: 120 },
      count: 3,
    });
    expect(clips).toEqual([]);
  });
});
