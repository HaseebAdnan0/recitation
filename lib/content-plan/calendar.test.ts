import { describe, expect, it } from "vitest";
import {
  calendarEntries,
  dayKey,
  groupByDay,
  monthDays,
  monthFrom,
  moveToDay,
  toLocalInput,
} from "@/lib/content-plan/calendar";
import type { PlanItem, PostedVideo } from "@/lib/content-plan/types";

const local = (year: number, month: number, day: number, hour = 0, minute = 0) =>
  new Date(year, month - 1, day, hour, minute).toISOString();

const plan = (id: string, postAt: string): PlanItem => ({
  id,
  title: id,
  passage: null,
  reciter: null,
  platforms: ["tiktok"],
  postAt,
  status: "planned",
  projectId: null,
  autopilotId: null,
});

const post = (id: string, postedAt: string, planItemId: string | null = null): PostedVideo => ({
  id,
  title: id,
  passage: null,
  reciter: null,
  platform: "tiktok",
  url: "https://www.tiktok.com/@a/video/1",
  externalId: null,
  durationMs: null,
  planItemId,
  postedAt,
  views: null,
  likes: null,
  statsAt: null,
});

describe("monthDays", () => {
  it("covers the month in whole weeks from Sunday", () => {
    const days = monthDays(new Date(2026, 11, 1));
    expect(days).toHaveLength(35);
    expect(dayKey(days[0])).toBe("2026-11-29");
    expect(dayKey(days[34])).toBe("2027-01-02");
  });

  it("adds no empty week to a month that fits exactly", () => {
    expect(monthDays(new Date(2026, 1, 1))).toHaveLength(28);
  });

  it("steps across the end of the year", () => {
    expect(dayKey(monthFrom(new Date(2026, 11, 31), 1))).toBe("2027-01-01");
  });
});

describe("calendar entries", () => {
  it("puts each video on the viewer's own day, soonest first", () => {
    const entries = calendarEntries(
      [plan("late", local(2026, 12, 12, 23, 59)), plan("next", local(2026, 12, 13))],
      [post("early", local(2026, 12, 12, 0, 1))],
    );
    const days = groupByDay(entries);
    expect(days.get("2026-12-12")?.map(({ id }) => id)).toEqual(["early", "late"]);
    expect(days.get("2026-12-13")?.map(({ id }) => id)).toEqual(["next"]);
  });

  it("shows a planned video that went out only as its posts", () => {
    const at = local(2026, 12, 12, 18);
    expect(calendarEntries([plan("a", at)], [post("p", at, "a")]).map(({ id }) => id)).toEqual(["p"]);
  });
});

describe("moving and editing times", () => {
  it("keeps the time of day on another day", () => {
    expect(moveToDay(local(2026, 1, 31, 18, 30), "2026-02-28")).toBe(local(2026, 2, 28, 18, 30));
  });

  it("shows a time as the field needs it", () => {
    expect(toLocalInput(local(2026, 3, 4, 5, 6))).toBe("2026-03-04T05:06");
  });
});
