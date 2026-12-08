import { describe, it, expect } from "vitest";
import type { AyahWord, VerseTiming, WaqfMark } from "@/lib/types";
import { buildScreens, MAX_WORDS_PER_SCREEN, splitPoints, splitTranslation } from "./screens";

function words(count: number, marks: Record<number, WaqfMark> = {}): AyahWord[] {
  return Array.from({ length: count }, (_, i) => ({
    position: i + 1,
    textUthmani: `w${i + 1}`,
    stopMark: marks[i + 1],
  }));
}

function timing(number: number, count: number, startMs: number, withSegments = true): VerseTiming {
  return {
    verseKey: `2:${number}`,
    number,
    startMs,
    endMs: startMs + count * 500,
    words: withSegments
      ? Array.from({ length: count }, (_, i) => [i + 1, startMs + i * 500, startMs + (i + 1) * 500])
      : undefined,
  };
}

describe("splitPoints", () => {
  it("keeps normal ayahs on one screen", () => {
    expect(splitPoints(words(MAX_WORDS_PER_SCREEN))).toEqual([]);
  });

  it("splits a long ayah at a nearby pause sign", () => {
    // 40 words → 3 screens; ideal splits after words 13 and 27.
    const points = splitPoints(words(40, { 15: "jaiz", 26: "mutlaq" }));
    expect(points).toEqual([14, 25]);
  });

  it("never splits on a لا sign", () => {
    const points = splitPoints(words(40, { 13: "la", 27: "la" }));
    expect(points).not.toContain(12);
    expect(points).not.toContain(26);
    expect(points).toHaveLength(2);
  });
});

describe("splitTranslation", () => {
  it("splits at the clause break nearest each share", () => {
    const parts = splitTranslation("One two three, four five six. Seven eight nine; ten eleven.", 3);
    expect(parts).toEqual(["One two three,", "four five six. Seven eight nine;", "ten eleven."]);
  });

  it("falls back to word boundaries without punctuation", () => {
    const parts = splitTranslation("alpha beta gamma delta", 2);
    expect(parts).toHaveLength(2);
    expect(parts.join(" ")).toBe("alpha beta gamma delta");
  });
});

describe("buildScreens", () => {
  it("gives a long ayah several gapless screens timed by its words", () => {
    const screens = buildScreens([
      { timing: timing(1, 5, 0), words: words(5), arabic: "short", translation: "Short." },
      {
        timing: timing(2, 40, 2500),
        words: words(40, { 15: "jaiz" }),
        arabic: "long",
        translation: "Part one, part two, part three.",
      },
    ]);
    expect(screens.map((s) => s.number)).toEqual([1, 2, 2, 2]);
    expect(screens[0].arabic).toBe("short");
    expect(screens[1]).toMatchObject({ startMs: 2500, endMs: 2500 + 15 * 500 });
    expect(screens[1].arabic.split(" ")).toHaveLength(15);
    for (let i = 2; i < screens.length; i++) expect(screens[i].startMs).toBe(screens[i - 1].endMs);
    expect(screens.at(-1)!.endMs).toBe(2500 + 40 * 500);
  });

  it("interpolates screen times when the audio has no word segments", () => {
    const screens = buildScreens([{ timing: timing(2, 40, 0, false), words: words(40), arabic: "x" }]);
    expect(screens.length).toBeGreaterThan(1);
    expect(screens[0].startMs).toBe(0);
    expect(screens.at(-1)!.endMs).toBe(20000);
  });

  it("splits only the recited words of a trimmed ayah", () => {
    const screens = buildScreens([
      { timing: timing(2, 40, 0), words: words(40), arabic: "x", fromWord: 21 },
    ]);
    expect(screens).toHaveLength(1);
  });
});
