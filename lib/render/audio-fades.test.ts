import { describe, it, expect } from "vitest";
import {
  activeEntryAtSceneMs,
  assembleTimelinePcm,
  compileTimeline,
  fadeGainAtSceneMs,
  sourcePositionAtSceneMs,
  type TimelineScreenInput,
} from "./audio-fades";

const baseScreens: TimelineScreenInput[] = [
  {
    verseKey: "3:102",
    surah: 3,
    number: 102,
    startMs: 15_000,
    endMs: 30_000,
    sourceId: "src-1",
    segmentId: "seg-1",
    clipId: "clip-1",
  },
  {
    verseKey: "3:103",
    surah: 3,
    number: 103,
    startMs: 30_000,
    endMs: 45_000,
    sourceId: "src-1",
    segmentId: "seg-2",
    clipId: "clip-1",
  },
];

describe("compileTimeline", () => {
  it("applies a 400ms fade-in with 200ms pre-speech and 200ms overlap", () => {
    const compiled = compileTimeline(baseScreens, {
      fadeIn: { durationMs: 400, overlapMs: 200 },
      fadeOut: { durationMs: 400, overlapMs: 200 },
    });

    expect(compiled.slices).toHaveLength(1);
    // Starts 200ms before 15_000 (at 14_800), ends 200ms after 45_000 (at 45_200).
    expect(compiled.slices[0]).toMatchObject({
      sourceStartMs: 14_800,
      sourceEndMs: 45_200,
      padBeforeMs: 0,
      padAfterMs: 0,
      sceneStartMs: 0,
      sceneEndMs: 30_400,
    });
    expect(compiled.durationMs).toBe(30_400);
    // At sceneMs = 0: gain 0; at 200ms (recitation start): gain 0.5; at 400ms: gain 1.0.
    expect(fadeGainAtSceneMs(compiled, 0)).toBeCloseTo(0, 5);
    expect(fadeGainAtSceneMs(compiled, 200)).toBeCloseTo(0.5, 5);
    expect(fadeGainAtSceneMs(compiled, 400)).toBeCloseTo(1, 5);
    // Fade-out over [30_000, 30_400]: at 30_200 (recitation end): gain 0.5; at 30_400: 0.
    expect(fadeGainAtSceneMs(compiled, 30_000)).toBeCloseTo(1, 5);
    expect(fadeGainAtSceneMs(compiled, 30_200)).toBeCloseTo(0.5, 5);
    expect(fadeGainAtSceneMs(compiled, 30_400)).toBeCloseTo(0, 5);
  });

  it("pads silence when pre-speech fade-in extends before 0ms or fade-out passes source end", () => {
    const nearEdge: TimelineScreenInput[] = [
      {
        verseKey: "1:1",
        surah: 1,
        number: 1,
        startMs: 50,
        endMs: 4900,
        sourceId: "src-1",
        segmentId: "seg-1",
      },
    ];
    const compiled = compileTimeline(
      nearEdge,
      {
        fadeIn: { durationMs: 400, overlapMs: 100 }, // 300ms outside => 250ms padBeforeMs
        fadeOut: { durationMs: 400, overlapMs: 100 }, // 300ms outside => 200ms padAfterMs
      },
      new Map([["src-1", 5000]]),
    );

    expect(compiled.slices[0]).toMatchObject({
      sourceStartMs: 0,
      sourceEndMs: 5000,
      padBeforeMs: 250,
      padAfterMs: 200,
    });
    expect(compiled.durationMs).toBe(5450);
    expect(sourcePositionAtSceneMs(compiled, 100)?.inSilence).toBe(true);
    expect(sourcePositionAtSceneMs(compiled, 300)).toMatchObject({ sourceMs: 50, inSilence: false });
    expect(sourcePositionAtSceneMs(compiled, 5350)?.inSilence).toBe(true);
  });

  it("stitches combined clips from disjoint ranges and different sources in exact order", () => {
    const combined: TimelineScreenInput[] = [
      {
        verseKey: "3:102",
        surah: 3,
        number: 102,
        startMs: 60_000,
        endMs: 65_000,
        sourceId: "src-1",
        segmentId: "seg-a",
        clipId: "clip-1",
      },
      {
        verseKey: "3:102",
        surah: 3,
        number: 102,
        startMs: 10_000,
        endMs: 15_000,
        sourceId: "src-2",
        segmentId: "seg-b",
        clipId: "clip-2",
      },
    ];
    const compiled = compileTimeline(combined);
    expect(compiled.slices).toHaveLength(2);
    expect(compiled.durationMs).toBe(10_000);
    expect(activeEntryAtSceneMs(compiled, 2500)).toBe(0);
    expect(activeEntryAtSceneMs(compiled, 7500)).toBe(1);
    expect(sourcePositionAtSceneMs(compiled, 2000)).toMatchObject({
      sourceId: "src-1",
      sourceMs: 62_000,
    });
    expect(sourcePositionAtSceneMs(compiled, 7000)).toMatchObject({
      sourceId: "src-2",
      sourceMs: 12_000,
    });
  });

  it("splits cleanly when a middle ayah is removed so skipped audio is not played", () => {
    const skippedMiddle: TimelineScreenInput[] = [
      {
        verseKey: "1:2",
        surah: 1,
        number: 2,
        startMs: 0,
        endMs: 4000,
        sourceId: "src-1",
        segmentId: "seg-1",
        clipId: "clip-1",
      },
      {
        verseKey: "1:4",
        surah: 1,
        number: 4,
        startMs: 6000,
        endMs: 10_000,
        sourceId: "src-1",
        segmentId: "seg-3",
        clipId: "clip-1",
      },
    ];
    const compiled = compileTimeline(skippedMiddle);
    expect(compiled.slices).toHaveLength(2);
    expect(compiled.durationMs).toBe(8000);
  });
});

describe("assembleTimelinePcm", () => {
  it("concatenates slices and applies fade-in and fade-out ramps", () => {
    const sampleRate = 1000; // 1 sample per ms for exact sample checks
    const src1 = new Float32Array(2000).fill(1.0);
    const src2 = new Float32Array(2000).fill(0.5);

    const compiled = compileTimeline(
      [
        {
          verseKey: "1:1",
          surah: 1,
          number: 1,
          startMs: 500,
          endMs: 1000,
          sourceId: "s1",
          segmentId: "a",
          clipId: "c1",
        },
        {
          verseKey: "1:2",
          surah: 1,
          number: 2,
          startMs: 200,
          endMs: 700,
          sourceId: "s2",
          segmentId: "b",
          clipId: "c2",
        },
      ],
      {
        fadeIn: { durationMs: 200, overlapMs: 100 }, // starts at 400ms in s1
        fadeOut: { durationMs: 200, overlapMs: 100 }, // ends at 800ms in s2
      },
    );

    const pcm = assembleTimelinePcm(
      compiled,
      new Map([
        ["s1", { sampleRate, channelData: [src1] }],
        ["s2", { sampleRate, channelData: [src2] }],
      ]),
      sampleRate,
      1,
    );

    // Slice 1: 400..1000 (600ms) + Slice 2: 200..800 (600ms) = 1200ms = 1200 frames
    expect(pcm.totalFrames).toBe(1200);
    const ch = pcm.channelData[0];
    // Start of fade-in is 0, midpoint (100ms) is ~0.5, past fade-in (300ms) is 1.0
    expect(ch[0]).toBeCloseTo(0, 3);
    expect(ch[100]).toBeCloseTo(0.5, 2);
    expect(ch[300]).toBeCloseTo(1.0, 3);
    // Middle of slice 2 (800ms) is 0.5
    expect(ch[800]).toBeCloseTo(0.5, 3);
    // Midpoint of fade-out (1100ms) is ~0.25, final sample is 0
    expect(ch[1100]).toBeCloseTo(0.25, 2);
    expect(ch[1199]).toBeCloseTo(0, 3);
  });
});
