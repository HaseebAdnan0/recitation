import { describe, expect, it } from "vitest";
import { captionTracks, toSrt } from "@/lib/publish/captions";
import { compileTimeline, NO_FADES } from "@/lib/render/audio-fades";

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

describe("subtitles of a translation", () => {
  it("follow the video's times, not the recording's", () => {
    const screens = [
      { arabic: "وَٱلْعَصْرِ", translation: "By time," },
      { arabic: "إِنَّ", translation: "Indeed, mankind is in loss," },
    ];
    const SAHEEH = 20;
    const { compiledEntries } = compileTimeline(
      [
        { verseKey: "103:1", surah: 103, number: 1, startMs: 61_000, endMs: 63_250, sourceId: "a", segmentId: "1" },
        { verseKey: "103:2", surah: 103, number: 2, startMs: 63_250, endMs: 67_005, sourceId: "a", segmentId: "2" },
      ],
      NO_FADES,
    );
    const english = captionTracks(screens, compiledEntries, SAHEEH).find(({ language }) => language === "en");
    expect(toSrt(english!.cues)).toBe(
      "1\n00:00:00,000 --> 00:00:02,250\nBy time,\n\n2\n00:00:02,250 --> 00:00:06,005\nIndeed, mankind is in loss,\n",
    );
  });
});
