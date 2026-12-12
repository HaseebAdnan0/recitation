import { describe, expect, it } from "vitest";
import { captionRuns, captionScene, captionScreens, drawCaption, type CaptionScene } from "@/lib/render/caption-layer";
import type { Timeline } from "@/lib/render/timing";
import { DEFAULT_CONFIG } from "@/lib/store";

const FPS = 30;
const entry = (index: number, startMs: number, endMs: number, continues = false) => ({
  index,
  verseKey: `1:${index + 1}`,
  number: index + 1,
  startMs,
  endMs,
  continues,
});
const TIMELINE: Timeline = {
  entries: [entry(0, 0, 2000), entry(1, 2000, 2900, true), entry(2, 3000, 5000)],
  audioStartMs: 0,
  audioEndMs: 5000,
  durationMs: 5000,
  endScreenMs: 3000,
};
const SCENE: CaptionScene = {
  config: { ...DEFAULT_CONFIG, overlayOpacity: 0.5 },
  verses: [{ arabic: "ٱلْحَمْدُ لِلَّهِ", translation: "Praise be to Allah", reference: "Al-Fatihah 1:2" }],
  timeline: TIMELINE,
};

const WIDTH = 1920;
const HEIGHT = 1080;

/** A canvas that notes what is drawn on it. */
function recordingContext() {
  const calls: Array<[name: string, ...args: unknown[]]> = [];
  const note = (name: string) => (...args: unknown[]) => void calls.push([name, ...args]);
  const ctx = {
    canvas: { width: WIDTH, height: HEIGHT },
    measureText: (text: string) => ({ width: text.length * 20 }),
    ...Object.fromEntries(
      ["clearRect", "fillRect", "drawImage", "fillText", "strokeText", "fill", "stroke", "beginPath", "save", "restore"].map(
        (name) => [name, note(name)],
      ),
    ),
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe("drawCaption", () => {
  it("draws only text, with no background, dimming, logo or end screen", () => {
    const { ctx, calls } = recordingContext();
    drawCaption(ctx, captionScene(SCENE), { index: 0, word: null, opacity: 1 });
    expect(calls[0]).toEqual(["clearRect", 0, 0, WIDTH, HEIGHT]);
    expect(new Set(calls.slice(1).map(([name]) => name))).toEqual(new Set(["fillText"]));
    const texts = calls.slice(1).map(([, text]) => text);
    expect(texts).toEqual(["ٱلْحَمْدُ", "لِلَّهِ", "Praise be to Allah", "Al-Fatihah 1:2"]);
  });
});

describe("captionScreens", () => {
  it("joins screens with the same words and leaves no gaps", () => {
    expect(captionScreens(TIMELINE)).toEqual([
      { index: 0, startMs: 0, endMs: 3000 },
      { index: 2, startMs: 3000, endMs: 5000 },
    ]);
  });
});

describe("captionRuns", () => {
  it("covers the recitation frame for frame, without the end screen", () => {
    const runs = captionRuns(captionScene(SCENE).timeline, FPS);
    expect(runs.reduce((sum, { frames }) => sum + frames, 0)).toBe(5 * FPS);
    expect(runs.length).toBeLessThan(5 * FPS);
    expect(runs.every(({ state }) => state.endScreen === undefined)).toBe(true);
  });
});
