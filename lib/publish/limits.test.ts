import { describe, expect, it } from "vitest";
import { INSTAGRAM_MAX_BYTES, instagramProblem, youtubeText } from "./limits";

const reel = { bytes: 5_000_000, seconds: 30, width: 1080 };

describe("instagramProblem", () => {
  it("accepts an ordinary vertical video", () => {
    expect(instagramProblem(reel)).toBeNull();
  });

  it.each([
    [{ seconds: 2 }, "3 seconds"],
    [{ seconds: 901 }, "15 minutes"],
    [{ width: 2560 }, "1080p"],
    [{ bytes: INSTAGRAM_MAX_BYTES + 1 }, "300 MB"],
  ])("rejects %o", (change, reason) => {
    expect(instagramProblem({ ...reel, ...change })).toContain(reason);
  });
});

describe("youtubeText", () => {
  it("drops angle brackets and surrounding spaces", () => {
    expect(youtubeText(" <b>Al-Fatihah</b> ", 100)).toBe("bAl-Fatihah/b");
  });

  it("shortens by character without splitting an emoji", () => {
    expect(youtubeText("ab🌙cd", 3)).toBe("ab🌙");
  });
});
