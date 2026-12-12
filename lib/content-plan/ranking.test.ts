import { describe, expect, it } from "vitest";
import { lengthOf, rankByViews, reciterOf, surahOf, totalsOf } from "@/lib/content-plan/ranking";
import type { PostedVideo } from "@/lib/content-plan/types";

const video = (change: Partial<PostedVideo>): PostedVideo => ({
  id: "v",
  title: "v",
  passage: null,
  reciter: null,
  platform: "instagram",
  url: "https://www.instagram.com/reel/a/",
  externalId: null,
  durationMs: null,
  planItemId: null,
  postedAt: "2026-12-12T00:00:00.000Z",
  views: null,
  likes: null,
  statsAt: null,
  ...change,
});

describe("rankByViews", () => {
  it("orders groups by average views, so posting often is no advantage", () => {
    const ranked = rankByViews(
      [
        video({ reciter: "A", views: 100 }),
        video({ reciter: "A", views: 200 }),
        video({ reciter: "B", views: 180 }),
      ],
      reciterOf,
    );
    expect(ranked).toEqual([
      { label: "B", videos: 1, averageViews: 180 },
      { label: "A", videos: 2, averageViews: 150 },
    ]);
  });

  it("leaves out videos with no views or no label, and counts a true zero", () => {
    const ranked = rankByViews(
      [video({ reciter: "A" }), video({ views: 5 }), video({ reciter: "B", views: 0 })],
      reciterOf,
    );
    expect(ranked).toEqual([{ label: "B", videos: 1, averageViews: 0 }]);
  });

  it("names the surah", () => {
    expect(surahOf(video({ passage: { surah: 1, fromAyah: 1, toAyah: 7 } }))).toBe("Al-Fatihah");
  });

  it.each([
    [30_000, "Up to 30 seconds"],
    [30_001, "30 to 60 seconds"],
    [180_000, "1 to 3 minutes"],
    [180_001, "Over 3 minutes"],
    [null, null],
  ])("sorts a length of %s", (durationMs, label) => {
    expect(lengthOf(video({ durationMs }))).toBe(label);
  });
});

describe("totalsOf", () => {
  it("adds up only known numbers", () => {
    expect(totalsOf([video({ views: 10 }), video({ views: 5, likes: 2 }), video({})])).toEqual({
      posted: 3,
      views: 15,
      likes: 2,
    });
  });

  it("says nothing rather than zero when no number is known", () => {
    expect(totalsOf([video({})])).toEqual({ posted: 1, views: null, likes: null });
  });
});
