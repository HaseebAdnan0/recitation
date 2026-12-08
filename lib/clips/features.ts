// ─────────────────────────────────────────────────────────────────────────
// Recitation audio features, computed locally (no model, no API quota).
// Pure + unit-testable: feed decoded samples in any chunk size, read back one
// loudness and one pitch value per hop.
//
// Audio is first reduced to a low analysis rate (the voice's pitch sits well
// under 1 kHz), then each frame gets:
//   - loudness in dB (RMS)
//   - pitch in semitones, from normalised autocorrelation, or NaN when the
//     frame is silent or unvoiced
// ─────────────────────────────────────────────────────────────────────────

export const ANALYSIS_RATE = 8000;
const FRAME = 512;
const HOP = 256;
export const HOP_SEC = HOP / ANALYSIS_RATE;

/** Pitch search range for a reciting voice. */
const MIN_PITCH_HZ = 70;
const MAX_PITCH_HZ = 500;
/** Autocorrelation peak needed to call a frame voiced. */
const VOICING_THRESHOLD = 0.5;
/** Frames quieter than this are treated as silence. */
const SILENCE_DB = -50;
const DB_FLOOR = -100;

export interface FeatureTrack {
  hopSec: number;
  /** Loudness per frame, dB relative to full scale. */
  loudnessDb: Float32Array;
  /** Pitch per frame in semitones above 55 Hz, NaN when unvoiced. */
  pitch: Float32Array;
}

function toSemitones(hz: number): number {
  return 12 * Math.log2(hz / 55);
}

function frameLoudnessDb(frame: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
  const rms = Math.sqrt(sum / frame.length);
  return rms > 0 ? Math.max(DB_FLOOR, 20 * Math.log10(rms)) : DB_FLOOR;
}

/** Pitch of one frame by normalised autocorrelation, or NaN when unvoiced. */
export function framePitch(frame: Float32Array, sampleRate = ANALYSIS_RATE): number {
  const minLag = Math.floor(sampleRate / MAX_PITCH_HZ);
  const maxLag = Math.min(frame.length - 1, Math.ceil(sampleRate / MIN_PITCH_HZ));
  let energy = 0;
  for (let i = 0; i < frame.length; i++) energy += frame[i] * frame[i];
  if (energy === 0) return NaN;

  let bestLag = 0;
  let bestCorr = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    let lagEnergy = 0;
    for (let i = 0; i + lag < frame.length; i++) {
      corr += frame[i] * frame[i + lag];
      lagEnergy += frame[i + lag] * frame[i + lag];
    }
    const normalised = corr / Math.sqrt(energy * lagEnergy || 1);
    if (normalised > bestCorr) {
      bestCorr = normalised;
      bestLag = lag;
    }
  }
  if (bestCorr < VOICING_THRESHOLD || bestLag === 0) return NaN;
  return toSemitones(sampleRate / bestLag);
}

/**
 * Streams samples in, resamples to the analysis rate by block averaging (a
 * crude low-pass that is plenty for pitch under 500 Hz), and emits frames.
 */
export class FeatureExtractor {
  private readonly step: number;
  private phase = 0;
  private blockSum = 0;
  private blockCount = 0;
  private readonly frame = new Float32Array(FRAME);
  private filled = 0;
  private readonly loudness: number[] = [];
  private readonly pitch: number[] = [];

  constructor(sourceRate: number) {
    this.step = ANALYSIS_RATE / sourceRate;
  }

  push(samples: Float32Array): void {
    for (let i = 0; i < samples.length; i++) {
      this.blockSum += samples[i];
      this.blockCount++;
      this.phase += this.step;
      if (this.phase < 1) continue;
      this.phase -= 1;
      this.addSample(this.blockSum / this.blockCount);
      this.blockSum = 0;
      this.blockCount = 0;
    }
  }

  private addSample(value: number): void {
    this.frame[this.filled++] = value;
    if (this.filled < FRAME) return;
    const db = frameLoudnessDb(this.frame);
    this.loudness.push(db);
    this.pitch.push(db < SILENCE_DB ? NaN : framePitch(this.frame));
    // Slide by one hop: keep the frame's second half as the next first half.
    this.frame.copyWithin(0, HOP);
    this.filled = FRAME - HOP;
  }

  finish(): FeatureTrack {
    return {
      hopSec: HOP_SEC,
      loudnessDb: Float32Array.from(this.loudness),
      pitch: Float32Array.from(this.pitch),
    };
  }
}
