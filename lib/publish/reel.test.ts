import { describe, expect, it } from "vitest";
import { INSTAGRAM_CAPTION_MAX } from "./limits";
import { joinCaption, readHashtags, readReelOptions, readUsernames, reelFields, reelProblem } from "./reel";

describe("reading what was typed", () => {
  it("cleans usernames and hashtags", () => {
    expect(readUsernames("@one, two  @one")).toEqual(["one", "two"]);
    expect(readHashtags("quran, #Quran #قرآن al-asr")).toEqual(["#Quran", "#قرآن", "#alasr"]);
  });

  it("puts the title first and the hashtags last", () => {
    expect(joinCaption({ title: "A", caption: "", hashtags: "b" })).toBe("A\n\n#b");
  });
});

describe("reelProblem", () => {
  const problem = (caption: string, collaborators: string[] = []) => reelProblem({ caption, collaborators });

  it("accepts an ordinary post", () => {
    expect(problem("Hi #quran @someone", ["ayahtv.app"])).toBeNull();
  });

  it("explains what Instagram would reject", () => {
    expect(problem("a".repeat(INSTAGRAM_CAPTION_MAX + 5))).toContain("5 characters");
    expect(problem("#a ".repeat(31))).toContain("hashtags");
    expect(problem("@a ".repeat(21))).toContain("mentions");
    expect(problem("", ["a", "b", "c", "d"])).toContain("collaborators");
    expect(problem("", ["not/valid"])).toContain("not/valid");
  });
});

describe("reelFields", () => {
  it("leaves out what wasn't chosen", () => {
    expect(reelFields(readReelOptions({ caption: "Hi" }))).toEqual({ caption: "Hi", share_to_feed: "true", thumb_offset: "0" });
  });

  it("sends what was", () => {
    const options = readReelOptions({ caption: "", coverMs: 1500.4, collaborators: ["a"], audioName: " x ", shareToFeed: false, isTrial: true, isAiGenerated: true });
    expect(reelFields(options)).toEqual({
      caption: "",
      share_to_feed: "false",
      thumb_offset: "1500",
      collaborators: '["a"]',
      audio_name: "x",
      trial_params: '{"graduation_strategy":"MANUAL"}',
      is_ai_generated: "true",
    });
  });
});
