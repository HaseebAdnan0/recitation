import { describe, expect, it } from "vitest";
import { readPostLink } from "@/lib/content-plan/post-links";

describe("readPostLink", () => {
  it.each([
    ["tiktok", "https://www.tiktok.com/@someone/video/123"],
    ["tiktok", "https://vm.tiktok.com/ZM123/"],
    ["facebook", "https://fb.watch/abc/"],
    ["youtube", "https://youtu.be/GFoUCvaT3X8"],
    ["instagram", "https://www.instagram.com/reel/abc/"],
  ] as const)("accepts a %s link", (platform, link) => {
    expect(readPostLink(platform, ` ${link} `)).toBe(link);
  });

  it.each([
    ["another platform", "https://www.instagram.com/reel/abc/"],
    ["plain http", "http://www.tiktok.com/@someone/video/123"],
    ["a lookalike host", "https://tiktok.com.evil.com/video"],
    ["a host ending the same", "https://eviltiktok.com/video"],
    ["a user name in front", "https://www.tiktok.com@evil.com/video"],
    ["credentials", "https://me:secret@www.tiktok.com/video"],
    ["a port", "https://www.tiktok.com:8443/video"],
    ["a script", "javascript:alert(1)"],
    ["the home page", "https://www.tiktok.com/"],
    ["text", "my video"],
    ["nothing", undefined],
    ["a very long link", `https://www.tiktok.com/${"a".repeat(600)}`],
  ])("refuses %s", (_, link) => {
    expect(readPostLink("tiktok", link)).toBeNull();
  });
});
