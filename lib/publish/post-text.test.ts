import { describe, expect, it } from "vitest";
import { YOUTUBE_TITLE_MAX } from "@/lib/publish/limits";
import { videoTitle } from "@/lib/publish/post-text";

const subject = { passage: "Al-'Asr 103:1-3", translation: "", reciter: "Mishari Rashid al-`Afasy" };

describe("videoTitle", () => {
  it("names the surah, ayahs and reciter before the short title", () => {
    expect(videoTitle(subject, "Time and what we lose", YOUTUBE_TITLE_MAX)).toBe(
      "Surah Al-'Asr 103:1-3, Mishari Rashid al-`Afasy | Time and what we lose",
    );
  });

  it("leaves out what is unknown", () => {
    expect(videoTitle({ ...subject, reciter: null }, undefined, YOUTUBE_TITLE_MAX)).toBe("Surah Al-'Asr 103:1-3");
  });

  it("drops the reciter when the title would be too long", () => {
    expect(videoTitle(subject, "Time and what we lose", 50)).toBe("Surah Al-'Asr 103:1-3 | Time and what we lose");
  });
});
