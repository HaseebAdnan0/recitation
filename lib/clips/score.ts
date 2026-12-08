// ─────────────────────────────────────────────────────────────────────────
// Clip finding: turn a timed recitation + its audio features into ranked,
// non-overlapping clips that start and end at sound stopping points.
// Pure + unit-testable.
//
// 1. `buildCuts` lists every gap between words with its waqf verdict and the
//    audio time on each side of it. Only ok/soft gaps can bound a clip.
// 2. `measureWindow` describes the audio between two cuts:
//      swell    loudness lift above the window's quiet floor, in dB
//      range    pitch spread (10th to 90th percentile), in semitones
//      sustain  share of time on long, steady notes (madd, tarannum)
//      flow     share of time voiced, i.e. reciting rather than pausing
//      quaver   frame-to-frame pitch wobble inside voiced runs
// 3. `findClips` ranks every candidate window by the percentile of each
//    measure among all candidates, then keeps the best non-overlapping ones.
// ─────────────────────────────────────────────────────────────────────────

import type { PassageRange, VerseTiming } from "@/lib/types";
import { judgeCut, type AyahStops, type CutSeverity, type CutVerdict } from "@/lib/quran/waqf";
import type { FeatureTrack } from "@/lib/clips/features";

export interface Cut {
  /** The gap after word `word` of ayah `ayah`. */
  ayah: number;
  word: number;
  verdict: CutVerdict;
  /** When the word before the gap finishes. */
  endMs: number;
  /** When the word after the gap starts (null after the last timed word). */
  nextStartMs: number | null;
  /** The word after the gap, for passages that start here. */
  next: { ayah: number; word: number } | null;
}

export type Measure = "swell" | "range" | "sustain" | "flow" | "quaver";

export interface ClipLength {
  minSec: number;
  maxSec: number;
}

export interface Clip {
  surah: number;
  /** Index of the passage (in `findClips` input) this clip was cut from. */
  source: number;
  startMs: number;
  endMs: number;
  passage: PassageRange;
  /** 0..1, relative to the other candidates in this recording. */
  score: number;
  /** Measures this clip stands out on, strongest first. */
  highlights: Measure[];
  start: CutVerdict;
  end: CutVerdict;
}

const WEIGHTS: Record<Measure, number> = {
  swell: 0.25,
  range: 0.25,
  sustain: 0.25,
  flow: 0.15,
  quaver: 0.1,
};
/** Score taken off for each clip edge that is allowed but not ideal. */
const SOFT_EDGE_PENALTY = 0.08;
/** A measure counts as a highlight when it beats this share of candidates. */
const HIGHLIGHT_PERCENTILE = 0.75;
/** Candidates measured per recording; hours of audio would otherwise yield tens of thousands. */
const MAX_CANDIDATES = 1500;
/** Two clips may share at most this fraction of the shorter one. */
const MAX_OVERLAP = 0.2;
/** A note this long with pitch this steady counts as sustained. */
const SUSTAIN_MIN_SEC = 0.6;
const SUSTAIN_MAX_SEMITONES = 0.6;
/** Pitch jumps larger than this are octave errors or new notes, not wobble. */
const QUAVER_MAX_STEP = 1.5;

export const MEASURE_LABEL: Record<Measure, string> = {
  swell: "Rising intensity",
  range: "Wide melodic range",
  sustain: "Long sustained notes",
  flow: "Unbroken flow",
  quaver: "Emotional quaver",
};

/** Every gap between timed words, in recitation order, with its verdict. */
export function buildCuts(verses: VerseTiming[], stops: AyahStops[]): Cut[] {
  const words = [...verses]
    .sort((a, b) => a.number - b.number)
    .flatMap((verse) =>
      (verse.words ?? []).map(([position, startMs, endMs]) => ({
        ayah: verse.number,
        word: position,
        startMs,
        endMs,
      })),
    );

  const cuts: Cut[] = [];
  const first = words[0];
  if (first && first.word === 1) {
    const previousAyah = first.ayah - 1;
    const previousWords = stops.find((a) => a.number === previousAyah)?.words?.length ?? 0;
    cuts.push({
      ayah: previousAyah,
      word: previousWords,
      verdict: judgeCut(stops, { ayah: previousAyah, word: previousWords }),
      endMs: first.startMs,
      nextStartMs: first.startMs,
      next: { ayah: first.ayah, word: first.word },
    });
  }
  words.forEach((word, index) => {
    const following = words[index + 1];
    cuts.push({
      ayah: word.ayah,
      word: word.word,
      verdict: judgeCut(stops, { ayah: word.ayah, word: word.word }),
      endMs: word.endMs,
      nextStartMs: following?.startMs ?? null,
      next: following ? { ayah: following.ayah, word: following.word } : null,
    });
  });
  return cuts;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))));
  return sorted[index];
}

/** Describe the audio between two times. Every measure grows with "more". */
export function measureWindow(track: FeatureTrack, startMs: number, endMs: number): Record<Measure, number> {
  const from = Math.max(0, Math.floor(startMs / 1000 / track.hopSec));
  const to = Math.min(track.loudnessDb.length, Math.ceil(endMs / 1000 / track.hopSec));
  const frames = Math.max(1, to - from);

  const loudness: number[] = [];
  const voicedPitch: number[] = [];
  let sustainedFrames = 0;
  let runStart = -1;
  let runMin = Infinity;
  let runMax = -Infinity;
  let wobble = 0;
  let wobbleSteps = 0;

  const closeRun = (end: number) => {
    if (runStart >= 0 && (end - runStart) * track.hopSec >= SUSTAIN_MIN_SEC) {
      sustainedFrames += end - runStart;
    }
    runStart = -1;
    runMin = Infinity;
    runMax = -Infinity;
  };

  for (let i = from; i < to; i++) {
    loudness.push(track.loudnessDb[i]);
    const pitch = track.pitch[i];
    if (Number.isNaN(pitch)) {
      closeRun(i);
      continue;
    }
    voicedPitch.push(pitch);
    const previous = track.pitch[i - 1];
    if (i > from && !Number.isNaN(previous) && Math.abs(pitch - previous) < QUAVER_MAX_STEP) {
      wobble += Math.abs(pitch - previous);
      wobbleSteps++;
    }
    const nextMin = Math.min(runMin, pitch);
    const nextMax = Math.max(runMax, pitch);
    if (runStart >= 0 && nextMax - nextMin > SUSTAIN_MAX_SEMITONES) closeRun(i);
    if (runStart < 0) runStart = i;
    runMin = Math.min(runMin, pitch);
    runMax = Math.max(runMax, pitch);
  }
  closeRun(to);

  const sortedLoudness = [...loudness].sort((a, b) => a - b);
  const sortedPitch = [...voicedPitch].sort((a, b) => a - b);
  return {
    swell: percentile(sortedLoudness, 0.9) - percentile(sortedLoudness, 0.2),
    range: percentile(sortedPitch, 0.9) - percentile(sortedPitch, 0.1),
    sustain: sustainedFrames / frames,
    flow: voicedPitch.length / frames,
    quaver: wobbleSteps ? wobble / wobbleSteps : 0,
  };
}

interface Candidate {
  surah: number;
  source: number;
  startMs: number;
  endMs: number;
  startCut: Cut;
  endCut: Cut;
}

interface MeasuredCandidate extends Candidate {
  measures: Record<Measure, number>;
}

const usable = (cut: Cut) => cut.verdict.severity !== "high";

function softEdges(...severities: CutSeverity[]): number {
  return severities.filter((s) => s === "soft").length;
}

function enumerate(
  passage: { surah: number; source: number },
  cuts: Cut[],
  length: ClipLength,
): Candidate[] {
  const candidates: Candidate[] = [];
  for (let i = 0; i < cuts.length; i++) {
    const startCut = cuts[i];
    if (!usable(startCut) || startCut.nextStartMs === null) continue;
    for (let j = i + 1; j < cuts.length; j++) {
      const endCut = cuts[j];
      const seconds = (endCut.endMs - startCut.nextStartMs) / 1000;
      if (seconds > length.maxSec) break;
      if (seconds < length.minSec || !usable(endCut)) continue;
      candidates.push({
        ...passage,
        startMs: startCut.nextStartMs,
        endMs: endCut.endMs,
        startCut,
        endCut,
      });
    }
  }
  return candidates;
}

/** At most MAX_CANDIDATES, spread over the recording, preferring ideal edges. */
function thin(candidates: Candidate[]): Candidate[] {
  if (candidates.length <= MAX_CANDIDATES) return candidates;
  const ideal = candidates.filter(
    (c) => softEdges(c.startCut.verdict.severity, c.endCut.verdict.severity) === 0,
  );
  const pool = ideal.length >= MAX_CANDIDATES ? ideal : candidates;
  const step = pool.length / MAX_CANDIDATES;
  return Array.from({ length: MAX_CANDIDATES }, (_, i) => pool[Math.floor(i * step)]);
}

/** For each measure, each candidate's share of candidates it beats (0..1). */
function percentileRanks(candidates: MeasuredCandidate[]): Array<Record<Measure, number>> {
  const ranks = candidates.map(() => ({}) as Record<Measure, number>);
  for (const measure of Object.keys(WEIGHTS) as Measure[]) {
    const order = candidates
      .map((c, index) => ({ value: c.measures[measure], index }))
      .sort((a, b) => a.value - b.value);
    const denominator = Math.max(1, order.length - 1);
    order.forEach(({ index }, position) => {
      ranks[index][measure] = position / denominator;
    });
  }
  return ranks;
}

function overlapShare(a: { startMs: number; endMs: number }, b: { startMs: number; endMs: number }): number {
  const shared = Math.min(a.endMs, b.endMs) - Math.max(a.startMs, b.startMs);
  const shorter = Math.min(a.endMs - a.startMs, b.endMs - b.startMs);
  return shared > 0 && shorter > 0 ? shared / shorter : 0;
}

function toPassage(candidate: Candidate, stops: AyahStops[]): PassageRange {
  const start = candidate.startCut.next!;
  const { ayah: endAyah, word: endWord } = candidate.endCut;
  const endAyahWords = stops.find((a) => a.number === endAyah)?.words?.length ?? 0;
  return {
    fromAyah: start.ayah,
    toAyah: endAyah,
    startWord: start.word > 1 ? start.word : undefined,
    endWord: endAyahWords && endWord < endAyahWords ? endWord : undefined,
  };
}

/** One recited passage to cut clips from; clips never cross between passages. */
export interface ClipSource {
  surah: number;
  verses: VerseTiming[];
  stops: AyahStops[];
}

/**
 * The best non-overlapping clips across every passage of a recording, highest
 * score first. Candidates are ranked against each other across passages.
 */
export function findClips(input: {
  passages: ClipSource[];
  track: FeatureTrack;
  length: ClipLength;
  count: number;
}): Clip[] {
  const spans = input.passages.flatMap((passage, source) =>
    enumerate(
      { surah: passage.surah, source },
      buildCuts(passage.verses, passage.stops),
      input.length,
    ),
  );
  const candidates = thin(spans).map((span) => ({
    ...span,
    measures: measureWindow(input.track, span.startMs, span.endMs),
  }));
  if (candidates.length === 0) return [];
  const ranks = percentileRanks(candidates);

  const scored = candidates.map((candidate, index) => {
    const rank = ranks[index];
    const weighted = (Object.keys(WEIGHTS) as Measure[]).reduce(
      (sum, measure) => sum + WEIGHTS[measure] * rank[measure],
      0,
    );
    const penalty =
      SOFT_EDGE_PENALTY *
      softEdges(candidate.startCut.verdict.severity, candidate.endCut.verdict.severity);
    const highlights = (Object.keys(WEIGHTS) as Measure[])
      .filter((measure) => rank[measure] >= HIGHLIGHT_PERCENTILE)
      .sort((a, b) => rank[b] - rank[a]);
    return { candidate, score: Math.max(0, weighted - penalty), highlights };
  });
  scored.sort((a, b) => b.score - a.score);

  const picked: Clip[] = [];
  for (const { candidate, score, highlights } of scored) {
    if (picked.length >= input.count) break;
    if (picked.some((clip) => overlapShare(clip, candidate) > MAX_OVERLAP)) continue;
    const stops = input.passages[candidate.source].stops;
    picked.push({
      surah: candidate.surah,
      source: candidate.source,
      startMs: candidate.startMs,
      endMs: candidate.endMs,
      passage: toPassage(candidate, stops),
      score,
      highlights,
      start: candidate.startCut.verdict,
      end: candidate.endCut.verdict,
    });
  }
  return picked;
}
