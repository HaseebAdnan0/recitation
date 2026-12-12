import { describe, expect, it } from "vitest";
import { handleProblem, readChannel, readHttpsUrl, youtubeThumbnail, type Channel } from "@/lib/channel/types";

const channel = (patch: Partial<Record<keyof Channel, unknown>> = {}) => ({
  handle: "noor-quran",
  name: "Noor Quran",
  bio: "",
  links: [],
  logo: null,
  isPublished: false,
  videoIds: [],
  ...patch,
});
const problemWith = (value: unknown) => {
  const read = readChannel(value);
  return "problem" in read ? read.problem : null;
};

describe("handleProblem", () => {
  it("accepts 3 to 30 letters, digits and hyphens", () => {
    for (const handle of ["abc", "noor-quran", "114", "a".repeat(30)]) expect(handleProblem(handle)).toBeNull();
  });

  it("refuses other lengths and characters", () => {
    for (const handle of ["", "ab", "a".repeat(31), "Noor", "a_b", "a.b", "a b", "نور", "-abc", "abc-", "a--b", "abc\n"]) {
      expect(handleProblem(handle)).not.toBeNull();
    }
  });

  it("keeps reserved words", () => {
    for (const handle of ["admin", "ayahtv", "api", "support"]) expect(handleProblem(handle)).toMatch(/reserved/);
  });
});

describe("readHttpsUrl", () => {
  it("accepts only https without a sign-in", () => {
    expect(readHttpsUrl(" https://example.com/a ")).toBe("https://example.com/a");
    for (const url of [
      "http://example.com",
      "javascript:alert(1)",
      "data:text/html,x",
      "mailto:a@example.com",
      "//example.com",
      "https://user:pass@example.com",
      "example.com",
      `https://example.com/${"a".repeat(300)}`,
      null,
    ]) {
      expect(readHttpsUrl(url)).toBeNull();
    }
  });
});

describe("youtubeThumbnail", () => {
  it("finds the video in every kind of address", () => {
    for (const url of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3",
      "https://youtu.be/dQw4w9WgXcQ",
      "https://youtube.com/shorts/dQw4w9WgXcQ",
    ]) {
      expect(youtubeThumbnail(url)).toBe("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
    }
  });

  it("is null for anything else", () => {
    for (const url of [
      "https://www.instagram.com/reel/dQw4w9WgXcQ/",
      "https://youtube.com.example.com/watch?v=dQw4w9WgXcQ",
      "https://youtu.be/../x",
      "junk",
    ]) {
      expect(youtubeThumbnail(url)).toBeNull();
    }
  });
});

describe("readChannel", () => {
  const link = { label: "Site", url: "https://example.com/" };

  it("keeps known fields, trimmed", () => {
    expect(readChannel({ ...channel({ name: " Noor " }), extra: 1 })).toEqual({ channel: channel({ name: "Noor" }) });
  });

  it("refuses bad links and too many of them", () => {
    expect(problemWith(channel({ links: [link] }))).toBeNull();
    expect(problemWith(channel({ links: [{ ...link, url: "javascript:alert(1)" }] }))).toMatch(/https/);
    expect(problemWith(channel({ links: [{ ...link, label: " " }] }))).not.toBeNull();
    expect(problemWith(channel({ links: Array(6).fill(link) }))).not.toBeNull();
  });

  it("keeps email addresses off the page, but not handles", () => {
    expect(problemWith(channel({ name: "me@example.com" }))).toMatch(/email/);
    expect(problemWith(channel({ bio: "Write to me@example.com" }))).toMatch(/email/);
    expect(problemWith(channel({ bio: "Follow @noor" }))).toBeNull();
    expect(problemWith(channel({ links: [{ ...link, url: "https://youtube.com/@noor.tv" }] }))).toBeNull();
  });

  it("refuses junk", () => {
    const badLogo = channel({ logo: "https://x.com/a.png" });
    for (const junk of [null, undefined, "text", [], badLogo, channel({ videoIds: [1] })]) {
      expect(problemWith(junk)).not.toBeNull();
    }
  });
});
