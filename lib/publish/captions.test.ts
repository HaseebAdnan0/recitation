import { describe, expect, it } from "vitest";
import { captionTracks, toSrt } from "@/lib/publish/captions";

describe("captionTracks", () => {
  it("joins screens that repeat the same text", () => {
    const [arabic] = captionTracks(
      [{ arabic: "وَٱلْعَصْرِ" }, { arabic: "وَٱلْعَصْرِ" }, { arabic: "إِنَّ" }],
      [
        { sceneStartMs: 0, sceneEndMs: 1000 },
        { sceneStartMs: 1000, sceneEndMs: 2000 },
        { sceneStartMs: 2000, sceneEndMs: 3000 },
      ],
      0,
    );
    expect(arabic.cues).toEqual([
      { startMs: 0, endMs: 2000, text: "وَٱلْعَصْرِ" },
      { startMs: 2000, endMs: 3000, text: "إِنَّ" },
    ]);
  });
});

describe("toSrt", () => {
  it("numbers cues with SRT timestamps", () => {
    expect(toSrt([{ startMs: 1500, endMs: 3_723_004, text: "By time" }])).toBe(
      "1\n00:00:01,500 --> 01:02:03,004\nBy time\n",
    );
  });
});
