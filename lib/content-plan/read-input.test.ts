import { describe, expect, it } from "vitest";
import { readPlanItem, readPostedVideo } from "@/lib/content-plan/read-input";

const PLAN = {
  title: " Al-Fatihah ",
  passage: { surah: 1, fromAyah: 1, toAyah: 7 },
  reciter: "",
  platforms: ["tiktok", "myspace", "youtube"],
  postAt: "2026-12-12T18:00:00+05:00",
};

const POST = { ...PLAN, platform: "tiktok", url: "https://www.tiktok.com/@a/video/1", postedAt: PLAN.postAt };

describe("readPlanItem", () => {
  it("cleans the details and stores the time in UTC", () => {
    expect(readPlanItem(PLAN)).toEqual({
      title: "Al-Fatihah",
      passage: PLAN.passage,
      reciter: null,
      platforms: ["youtube", "tiktok"],
      postAt: "2026-12-12T13:00:00.000Z",
      projectId: null,
    });
  });

  it.each([
    ["no title", { title: " " }],
    ["an ayah past the end", { passage: { surah: 1, fromAyah: 1, toAyah: 8 } }],
    ["ayahs out of order", { passage: { surah: 1, fromAyah: 5, toAyah: 2 } }],
    ["no platform", { platforms: ["myspace"] }],
    ["no time", { postAt: "soon" }],
  ])("refuses %s", (_, change) => {
    expect(readPlanItem({ ...PLAN, ...change })).toBeNull();
  });
});

describe("readPostedVideo", () => {
  it("never takes numbers from the browser", () => {
    expect(readPostedVideo({ ...POST, views: 1000 })).not.toHaveProperty("views");
  });

  it("refuses a link to another site", () => {
    expect(readPostedVideo({ ...POST, url: "https://example.com/video" })).toBeNull();
  });

  it("drops a malformed platform id", () => {
    expect(readPostedVideo({ ...POST, externalId: "1/../me" })?.externalId).toBeNull();
  });
});
