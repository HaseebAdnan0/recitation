// ─────────────────────────────────────────────────────────────────────────
// Multi-clip timeline compilation & audio fade engine.
// Pure + unit-testable (no DOM, no I/O).
//
// Maps an ordered list of Studio screens (which may include repeated ayahs,
// edited timestamps, removed middle ayahs, and combined clips from one or
// multiple recordings) onto:
//   - `slices`: continuous audio regions to play/export sequentially
//   - `entries`: per-screen output scene intervals [sceneStartMs, sceneEndMs)
//   - `fades`: normalized fade-in and fade-out ramps with adjustable overlap
// ─────────────────────────────────────────────────────────────────────────

import type { AudioFade, AudioFadeConfig } from "@/lib/types";
import type { Timeline, WordTime } from "@/lib/render/timing";

/** Max natural pause between consecutive ayahs of the same clip to keep continuous. */
const CONTINUOUS_GAP_MAX_MS = 2500;
/** Short anti-click micro-fade applied at hard cut seams between disjoint slices. */
const CUT_RAMP_MS = 12;
/** Quiet before and after a translation is read. */
const SPOKEN_PAUSE_MS = 400;

export const NO_FADES: AudioFadeConfig = {
  fadeIn: { durationMs: 0, overlapMs: 0 },
  fadeOut: { durationMs: 0, overlapMs: 0 },
};

export interface TimelineScreenInput {
  verseKey: string;
  surah: number;
  number: number;
  startMs: number;
  endMs: number;
  sourceId: string;
  segmentId: string;
  clipId?: string;
  continues?: boolean;
  /** A translation read aloud, not the recitation. */
  isSpoken?: boolean;
  /** In the source's time. */
  wordTimes?: WordTime[];
}

/** One continuous span of source audio placed onto the output timeline. */
export interface AudioSlice {
  sourceId: string;
  /** Absolute start inside `sourceId` (ms). */
  sourceStartMs: number;
  /** Absolute end inside `sourceId` (ms). */
  sourceEndMs: number;
  /** Silence padded before `sourceStartMs` (when fade-in lead-in reaches below 0). */
  padBeforeMs: number;
  /** Silence padded after `sourceEndMs` (when fade-out tail reaches past source end). */
  padAfterMs: number;
  /** Output scene start time (ms). */
  sceneStartMs: number;
  /** Output scene end time (ms). */
  sceneEndMs: number;
  /** A translation read aloud, not the recitation. */
  isSpoken?: boolean;
}

export interface CompiledEntry {
  index: number;
  verseKey: string;
  number: number;
  segmentId: string;
  sourceId: string;
  /** Absolute start inside `sourceId` (ms). */
  startMs: number;
  /** Absolute end inside `sourceId` (ms). */
  endMs: number;
  /** Output scene start time (ms). */
  sceneStartMs: number;
  /** Output scene end time (ms). */
  sceneEndMs: number;
  sliceIndex: number;
  continues?: boolean;
  /** In scene time. */
  wordTimes?: WordTime[];
}

export interface NormalizedFade {
  durationMs: number;
  overlapMs: number;
  /** Portion outside the recited audio (`durationMs - overlapMs`). */
  outsideMs: number;
}

export interface CompiledTimeline extends Timeline {
  compiledEntries: CompiledEntry[];
  slices: AudioSlice[];
  fadeIn: NormalizedFade;
  fadeOut: NormalizedFade;
}

export function normalizeFade(fade: AudioFade | undefined): NormalizedFade {
  const durationMs = Math.max(0, Math.round(fade?.durationMs ?? 0));
  const overlapMs = Math.min(durationMs, Math.max(0, Math.round(fade?.overlapMs ?? 0)));
  return { durationMs, overlapMs, outsideMs: durationMs - overlapMs };
}

/** Whether the audio of one screen runs on into the next, with no cut between. */
export function canJoinContinuously(prev: TimelineScreenInput, next: TimelineScreenInput): boolean {
  if (prev.sourceId !== next.sourceId) return false;
  // Screens split from the exact same ayah segment always stay continuous.
  if (prev.segmentId === next.segmentId) return true;
  // Distinct clip groups always cut cleanly so combined clips don't play skipped audio.
  if (prev.clipId !== next.clipId) return false;
  const gap = next.startMs - prev.endMs;
  if (gap < 0 || gap > CONTINUOUS_GAP_MAX_MS) return false;
  // If same surah and an intermediate ayah was explicitly removed, cut at the seam
  // unless the timestamps meet directly (e.g. a hand-adjusted boundary).
  if (
    gap > 50 &&
    prev.surah === next.surah &&
    next.number !== prev.number &&
    next.number !== prev.number + 1
  ) {
    return false;
  }
  return true;
}

/**
 * Compile ordered screens + fade config into sequential audio slices and
 * output-scene timestamps (`0..durationMs`).
 */
export function compileTimeline(
  screens: TimelineScreenInput[],
  fades: AudioFadeConfig = NO_FADES,
  sourceDurations?: ReadonlyMap<string, number>,
): CompiledTimeline {
  const fadeIn = normalizeFade(fades.fadeIn);
  const fadeOut = normalizeFade(fades.fadeOut);

  if (screens.length === 0) {
    return {
      entries: [],
      compiledEntries: [],
      slices: [],
      audioStartMs: 0,
      audioEndMs: 0,
      durationMs: 0,
      fadeIn,
      fadeOut,
    };
  }

  // Group screens into contiguous audio slices.
  interface RawSlice {
    sourceId: string;
    sourceStartMs: number;
    sourceEndMs: number;
    padBeforeMs: number;
    padAfterMs: number;
    screenIndices: number[];
    isSpoken?: boolean;
  }
  const rawSlices: RawSlice[] = [];
  for (let i = 0; i < screens.length; i++) {
    const s = screens[i];
    const startMs = Math.max(0, Math.round(s.startMs));
    const endMs = Math.max(startMs + 1, Math.round(s.endMs));
    const last = rawSlices[rawSlices.length - 1];
    const previousRecited = last?.isSpoken ? screens.findLastIndex((screen, j) => j < i && !screen.isSpoken) : -1;
    if (previousRecited >= 0 && !s.isSpoken && canJoinContinuously(screens[previousRecited], s)) {
      // The natural pause between the two ayahs stays, so the end of the recitation is never clipped.
      const recited = rawSlices[rawSlices.length - 2];
      recited.sourceEndMs = Math.max(recited.sourceEndMs, startMs);
    }
    if (last && canJoinContinuously(screens[i - 1], s)) {
      last.sourceEndMs = Math.max(last.sourceEndMs, endMs);
      last.screenIndices.push(i);
    } else {
      rawSlices.push({
        sourceId: s.sourceId,
        sourceStartMs: startMs,
        sourceEndMs: endMs,
        padBeforeMs: s.isSpoken ? SPOKEN_PAUSE_MS : 0,
        padAfterMs: s.isSpoken ? SPOKEN_PAUSE_MS : 0,
        screenIndices: [i],
        ...(s.isSpoken ? { isSpoken: true } : {}),
      });
    }
  }

  // Extend first slice backwards by fadeIn.outsideMs (pad silence if < 0).
  const firstSlice = rawSlices[0];
  if (fadeIn.outsideMs > 0) {
    const desiredStart = firstSlice.sourceStartMs - fadeIn.outsideMs;
    if (desiredStart >= 0) {
      firstSlice.sourceStartMs = desiredStart;
    } else {
      firstSlice.sourceStartMs = 0;
      firstSlice.padBeforeMs = -desiredStart;
    }
  }

  // Extend last slice forwards by fadeOut.outsideMs (pad silence if past source duration).
  const lastSlice = rawSlices[rawSlices.length - 1];
  if (fadeOut.outsideMs > 0) {
    const desiredEnd = lastSlice.sourceEndMs + fadeOut.outsideMs;
    const srcDur = lastSlice.isSpoken ? lastSlice.sourceEndMs : sourceDurations?.get(lastSlice.sourceId);
    if (srcDur !== undefined && srcDur > 0 && desiredEnd > srcDur) {
      lastSlice.sourceEndMs = Math.max(lastSlice.sourceEndMs, Math.round(srcDur));
      lastSlice.padAfterMs += Math.max(0, desiredEnd - lastSlice.sourceEndMs);
    } else {
      lastSlice.sourceEndMs = desiredEnd;
    }
  }

  // Place slices sequentially in output scene time [0..totalDurationMs].
  const slices: AudioSlice[] = [];
  const compiledEntries: CompiledEntry[] = new Array(screens.length);
  let sceneCursor = 0;

  rawSlices.forEach((raw, sliceIndex) => {
    const sliceLen = raw.padBeforeMs + (raw.sourceEndMs - raw.sourceStartMs) + raw.padAfterMs;
    const sliceSceneStart = sceneCursor;
    const sliceSceneEnd = sceneCursor + sliceLen;
    slices.push({
      sourceId: raw.sourceId,
      sourceStartMs: raw.sourceStartMs,
      sourceEndMs: raw.sourceEndMs,
      padBeforeMs: raw.padBeforeMs,
      padAfterMs: raw.padAfterMs,
      sceneStartMs: sliceSceneStart,
      sceneEndMs: sliceSceneEnd,
      ...(raw.isSpoken ? { isSpoken: true } : {}),
    });

    const audioOriginInScene = sliceSceneStart + raw.padBeforeMs - raw.sourceStartMs;
    raw.screenIndices.forEach((screenIdx, posInSlice) => {
      const s = screens[screenIdx];
      const startMs = Math.max(0, Math.round(s.startMs));
      const endMs = Math.max(startMs + 1, Math.round(s.endMs));
      const isVeryFirst = sliceIndex === 0 && posInSlice === 0;
      const isVeryLast = sliceIndex === rawSlices.length - 1 && posInSlice === raw.screenIndices.length - 1;
      const sceneStartMs = isVeryFirst ? 0 : Math.max(sliceSceneStart, Math.round(audioOriginInScene + startMs));
      const sceneEndMs = isVeryLast
        ? sliceSceneEnd
        : Math.min(sliceSceneEnd, Math.max(sceneStartMs + 1, Math.round(audioOriginInScene + endMs)));
      compiledEntries[screenIdx] = {
        index: screenIdx,
        verseKey: s.verseKey,
        number: s.number,
        segmentId: s.segmentId,
        sourceId: s.sourceId,
        startMs,
        endMs,
        sceneStartMs,
        sceneEndMs,
        sliceIndex,
        continues: s.continues,
        wordTimes: s.wordTimes?.map(([index, ms]) => [index, audioOriginInScene + ms]),
      };
    });

    sceneCursor = sliceSceneEnd;
  });

  // Expose scene-relative entries on `Timeline.entries` with `audioStartMs: 0`
  // so legacy `activeIndexAt(timeline, sceneMs)` works identically in scene time.
  const entries = compiledEntries.map((e) => ({
    index: e.index,
    verseKey: e.verseKey,
    number: e.number,
    startMs: e.sceneStartMs,
    endMs: e.sceneEndMs,
    continues: e.continues,
    wordTimes: e.wordTimes,
  }));

  return {
    entries,
    compiledEntries,
    slices,
    audioStartMs: 0,
    audioEndMs: sceneCursor,
    durationMs: sceneCursor,
    fadeIn,
    fadeOut,
  };
}

/** Active screen index at output scene time `sceneMs` (0..durationMs). */
export function activeEntryAtSceneMs(timeline: CompiledTimeline, sceneMs: number): number {
  const { compiledEntries } = timeline;
  if (compiledEntries.length === 0) return 0;
  if (sceneMs <= compiledEntries[0].sceneStartMs) return 0;
  const last = compiledEntries.length - 1;
  if (sceneMs >= compiledEntries[last].sceneEndMs) return last;
  for (let i = 0; i < compiledEntries.length; i++) {
    const e = compiledEntries[i];
    if (sceneMs >= e.sceneStartMs && sceneMs < e.sceneEndMs) return i;
    if (sceneMs < e.sceneStartMs) return Math.max(0, i - 1);
  }
  return last;
}

export interface SceneAudioPosition {
  sliceIndex: number;
  sourceId: string;
  /** Absolute source audio time (ms), clamped into the slice's audio range. */
  sourceMs: number;
  /** True when `sceneMs` falls inside silence padding (padBeforeMs / padAfterMs). */
  inSilence: boolean;
}

/** Map an output scene timestamp (ms) to the corresponding source recording position. */
export function sourcePositionAtSceneMs(
  timeline: CompiledTimeline,
  sceneMs: number,
): SceneAudioPosition | null {
  const { slices } = timeline;
  if (slices.length === 0) return null;
  const clamped = Math.max(0, Math.min(timeline.durationMs, sceneMs));
  let sliceIndex = slices.length - 1;
  for (let i = 0; i < slices.length; i++) {
    if (clamped < slices[i].sceneEndMs || i === slices.length - 1) {
      sliceIndex = i;
      break;
    }
  }
  const slice = slices[sliceIndex];
  const localMs = clamped - slice.sceneStartMs;
  const audioSpanMs = slice.sourceEndMs - slice.sourceStartMs;
  if (localMs < slice.padBeforeMs) {
    return {
      sliceIndex,
      sourceId: slice.sourceId,
      sourceMs: slice.sourceStartMs,
      inSilence: true,
    };
  }
  const intoAudioMs = localMs - slice.padBeforeMs;
  if (intoAudioMs > audioSpanMs || (intoAudioMs === audioSpanMs && slice.padAfterMs > 0)) {
    return {
      sliceIndex,
      sourceId: slice.sourceId,
      sourceMs: slice.sourceEndMs,
      inSilence: true,
    };
  }
  return {
    sliceIndex,
    sourceId: slice.sourceId,
    sourceMs: slice.sourceStartMs + intoAudioMs,
    inSilence: false,
  };
}

/** Where the recitation is at `sceneMs`. It waits where it stopped while a translation is read. */
export function recitationPositionAtSceneMs(timeline: CompiledTimeline, sceneMs: number): SceneAudioPosition | null {
  const position = sourcePositionAtSceneMs(timeline, sceneMs);
  if (!position || !timeline.slices[position.sliceIndex].isSpoken) return position;
  const sliceIndex = timeline.slices.findLastIndex((slice, i) => i < position.sliceIndex && !slice.isSpoken);
  if (sliceIndex < 0) return position;
  const { sourceId, sourceEndMs } = timeline.slices[sliceIndex];
  return { sliceIndex, sourceId, sourceMs: sourceEndMs, inSilence: true };
}

/**
 * Gain multiplier (0..1) at output scene time `sceneMs` from fadeIn + fadeOut.
 * Linear ramp across `[0, fadeIn.durationMs]` and `[durationMs - fadeOut.durationMs, durationMs]`.
 */
export function fadeGainAtSceneMs(timeline: CompiledTimeline, sceneMs: number): number {
  const total = timeline.durationMs;
  if (total <= 0) return 1;
  const t = Math.max(0, Math.min(total, sceneMs));
  let gain = 1;
  const inDur = Math.min(timeline.fadeIn.durationMs, total);
  if (inDur > 0 && t < inDur) {
    gain *= t / inDur;
  }
  const outDur = Math.min(timeline.fadeOut.durationMs, total);
  const outStart = total - outDur;
  if (outDur > 0 && t > outStart) {
    gain *= Math.max(0, (total - t) / outDur);
  }
  return gain;
}

export interface PlanarPcm {
  sampleRate: number;
  numChannels: number;
  channelData: Float32Array[];
  totalFrames: number;
}

export interface SourcePcm {
  sampleRate: number;
  channelData: Float32Array[];
}

/**
 * Assemble planar PCM for a `CompiledTimeline` from decoded source PCM buffers,
 * applying silence padding, internal cut anti-click micro-fades, and fade-in /
 * fade-out envelopes. Resamples linearly if a secondary source differs in rate.
 */
export function assembleTimelinePcm(
  timeline: CompiledTimeline,
  sources: ReadonlyMap<string, SourcePcm>,
  targetSampleRate: number,
  targetChannels: number,
): PlanarPcm {
  const totalFrames = Math.max(0, Math.round((timeline.durationMs / 1000) * targetSampleRate));
  const numChannels = Math.max(1, Math.min(2, targetChannels));
  const channelData = Array.from({ length: numChannels }, () => new Float32Array(totalFrames));
  if (totalFrames === 0) {
    return { sampleRate: targetSampleRate, numChannels, channelData, totalFrames: 0 };
  }

  const cutRampFrames = Math.round((CUT_RAMP_MS / 1000) * targetSampleRate);

  timeline.slices.forEach((slice, sliceIdx) => {
    const src = sources.get(slice.sourceId);
    if (!src || src.channelData.length === 0) return;

    const dstAudioStart = Math.round(((slice.sceneStartMs + slice.padBeforeMs) / 1000) * targetSampleRate);
    const audioLenFrames = Math.max(
      0,
      Math.round(((slice.sourceEndMs - slice.sourceStartMs) / 1000) * targetSampleRate),
    );
    const rateRatio = src.sampleRate / targetSampleRate;
    const srcStartSample = (slice.sourceStartMs / 1000) * src.sampleRate;
    const srcLen = src.channelData[0].length;

    for (let c = 0; c < numChannels; c++) {
      const dst = channelData[c];
      const srcChan = src.channelData[Math.min(c, src.channelData.length - 1)];
      for (let i = 0; i < audioLenFrames; i++) {
        const dstIdx = dstAudioStart + i;
        if (dstIdx < 0 || dstIdx >= totalFrames) continue;
        const srcPos = srcStartSample + i * rateRatio;
        const i0 = Math.floor(srcPos);
        if (i0 < 0 || i0 >= srcLen) continue;
        const frac = srcPos - i0;
        const s0 = srcChan[i0];
        const s1 = i0 + 1 < srcLen ? srcChan[i0 + 1] : s0;
        let sample = s0 + (s1 - s0) * frac;

        // Smooth hard seams between combined/disjoint slices without touching outer ends.
        if (sliceIdx > 0 && cutRampFrames > 0 && i < cutRampFrames) {
          sample *= i / cutRampFrames;
        }
        if (
          sliceIdx < timeline.slices.length - 1 &&
          cutRampFrames > 0 &&
          i >= audioLenFrames - cutRampFrames
        ) {
          sample *= (audioLenFrames - 1 - i) / cutRampFrames;
        }
        dst[dstIdx] = sample;
      }
    }
  });

  // Apply master fade-in and fade-out ramps in output scene coordinates.
  const fadeInFrames = Math.min(
    totalFrames,
    Math.round((timeline.fadeIn.durationMs / 1000) * targetSampleRate),
  );
  const fadeOutFrames = Math.min(
    totalFrames,
    Math.round((timeline.fadeOut.durationMs / 1000) * targetSampleRate),
  );

  if (fadeInFrames > 0) {
    for (let i = 0; i < fadeInFrames; i++) {
      const gain = i / fadeInFrames;
      for (let c = 0; c < numChannels; c++) channelData[c][i] *= gain;
    }
  }
  if (fadeOutFrames > 0) {
    const start = totalFrames - fadeOutFrames;
    for (let i = 0; i < fadeOutFrames; i++) {
      const gain = (fadeOutFrames - 1 - i) / fadeOutFrames;
      for (let c = 0; c < numChannels; c++) channelData[c][start + i] *= gain;
    }
  }

  return { sampleRate: targetSampleRate, numChannels, channelData, totalFrames };
}
