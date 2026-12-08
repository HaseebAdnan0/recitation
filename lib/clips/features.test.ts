import { describe, it, expect } from "vitest";
import { ANALYSIS_RATE, FeatureExtractor, framePitch } from "./features";

function sine(hz: number, seconds: number, rate: number, amplitude = 0.5): Float32Array {
  const out = new Float32Array(Math.round(seconds * rate));
  for (let i = 0; i < out.length; i++) out[i] = amplitude * Math.sin((2 * Math.PI * hz * i) / rate);
  return out;
}

describe("framePitch", () => {
  it("finds the pitch of a voiced tone", () => {
    const frame = sine(220, 512 / ANALYSIS_RATE, ANALYSIS_RATE);
    // 220 Hz is two octaves above 55 Hz: 24 semitones.
    expect(framePitch(frame)).toBeCloseTo(24, 0);
  });

  it("calls silence unvoiced", () => {
    expect(framePitch(new Float32Array(512))).toBeNaN();
  });
});

describe("FeatureExtractor", () => {
  it("resamples 48 kHz input and reports loudness and pitch per hop", () => {
    const extractor = new FeatureExtractor(48000);
    const tone = sine(165, 1, 48000);
    // Feed in uneven chunks, as a decoder would.
    extractor.push(tone.subarray(0, 10000));
    extractor.push(tone.subarray(10000));
    const track = extractor.finish();

    expect(track.loudnessDb.length).toBeGreaterThan(25);
    const voiced = Array.from(track.pitch).filter((p) => !Number.isNaN(p));
    expect(voiced.length).toBeGreaterThan(track.pitch.length * 0.8);
    // 165 Hz is 19 semitones above 55 Hz.
    expect(voiced[5]).toBeCloseTo(19, 0);
    expect(track.loudnessDb[5]).toBeGreaterThan(-12);
  });

  it("marks silence as unvoiced and quiet", () => {
    const extractor = new FeatureExtractor(16000);
    extractor.push(new Float32Array(16000));
    const track = extractor.finish();
    expect(Array.from(track.pitch).every(Number.isNaN)).toBe(true);
    expect(track.loudnessDb[0]).toBeLessThan(-90);
  });
});
