import { describe, expect, it } from "vitest";
import { dropIndex, placeBackgrounds, runAt } from "@/lib/render/backgrounds";
import type { BackgroundClip } from "@/lib/types";

const clip = (id: string, durationSec: number, durationMs?: number): BackgroundClip => ({
  id,
  durationMs,
  background: { id, source: "pexels", type: "video", previewImage: id, url: id, width: 1, height: 1, durationSec },
});
const place = (clips: BackgroundClip[], videoMs: number, isLooped = true) =>
  placeBackgrounds(clips, videoMs, isLooped).map(({ clipId, startMs, endMs }) => [clipId, startMs, endMs]);

describe("placeBackgrounds", () => {
  it("gives one untrimmed clip the whole video", () => {
    expect(place([clip("a", 10)], 60_000)).toEqual([["a", 0, 60_000]]);
  });

  it("takes turns until the video ends", () => {
    const placed = place([clip("a", 10), clip("b", 10), clip("c", 10)], 240_000);
    expect(placed).toHaveLength(24);
    expect(placed.slice(2, 4)).toEqual([["c", 20_000, 30_000], ["a", 30_000, 40_000]]);
    expect(placed.at(-1)).toEqual(["c", 230_000, 240_000]);
  });

  it("holds the last clip when not looping", () => {
    expect(place([clip("a", 10), clip("b", 10)], 60_000, false)).toEqual([["a", 0, 10_000], ["b", 10_000, 60_000]]);
  });

  it("uses trimmed lengths and cuts the last one short", () => {
    expect(place([clip("a", 10, 4000)], 9000)).toEqual([["a", 0, 4000], ["a", 4000, 8000], ["a", 8000, 9000]]);
  });
});

describe("runAt", () => {
  it("finds what plays at a moment", () => {
    const placed = placeBackgrounds([clip("a", 10), clip("b", 10)], 40_000, true);
    expect(runAt(placed, 10_000)?.clipId).toBe("b");
    expect(runAt([], 0)).toBeNull();
  });
});

describe("dropIndex", () => {
  it("counts the clips whose middle has been passed", () => {
    const placed = placeBackgrounds([clip("a", 10), clip("b", 10)], 40_000, true);
    expect(dropIndex(placed, 4000)).toBe(0);
    expect(dropIndex(placed, 12_000)).toBe(1);
    expect(dropIndex(placed, 39_000)).toBe(2);
    expect(dropIndex(placed, 39_000, "a")).toBe(1);
  });
});
