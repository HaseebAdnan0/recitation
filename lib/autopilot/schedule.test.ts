import { describe, expect, it } from "vitest";
import { canPlanNextMonth, isTimeZone, moveLateItems, PLAN_DAYS, postingSlots } from "@/lib/autopilot/schedule";

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const isoSlots = (...args: Parameters<typeof postingSlots>) => postingSlots(...args).map((slot) => slot.toISOString());

describe("postingSlots", () => {
  it("posts on the chosen weekdays at the chosen local time", () => {
    const times = { weekdays: [1, 5], time: "18:00", timeZone: "Asia/Karachi" };
    expect(isoSlots(times, new Date("2026-12-12T10:00:00Z"), 10)).toEqual([
      "2026-12-14T13:00:00.000Z",
      "2026-12-18T13:00:00.000Z",
      "2026-12-21T13:00:00.000Z",
    ]);
  });

  it("counts weekdays in the viewer's zone, not in UTC", () => {
    const times = { weekdays: [1], time: "02:00", timeZone: "Asia/Karachi" };
    expect(isoSlots(times, new Date("2026-12-12T10:00:00Z"), 7)).toEqual(["2026-12-13T21:00:00.000Z"]);
  });

  it("uses today only while its time is still ahead", () => {
    const times = { weekdays: EVERY_DAY, time: "12:00", timeZone: "UTC" };
    expect(isoSlots(times, new Date("2026-12-12T11:59:00Z"), 1)).toEqual(["2026-12-12T12:00:00.000Z"]);
    expect(isoSlots(times, new Date("2026-12-12T12:00:00Z"), 1)).toEqual(["2026-12-13T12:00:00.000Z"]);
  });

  it("keeps the local time when the clocks change", () => {
    const times = { weekdays: [0], time: "18:00", timeZone: "America/New_York" };
    expect(isoSlots(times, new Date("2026-03-01T00:00:00Z"), 9)).toEqual([
      "2026-03-01T23:00:00.000Z",
      "2026-03-08T22:00:00.000Z",
    ]);
    expect(isoSlots(times, new Date("2026-10-25T00:00:00Z"), 9)).toEqual([
      "2026-10-25T22:00:00.000Z",
      "2026-11-01T23:00:00.000Z",
    ]);
  });

  it("moves a time the clocks skip, and takes the first of one they repeat", () => {
    const sundayAt = (time: string, from: string) =>
      isoSlots({ weekdays: [0], time, timeZone: "America/New_York" }, new Date(from), 1);
    expect(sundayAt("02:30", "2026-03-08T05:00:00Z")).toEqual(["2026-03-08T07:30:00.000Z"]);
    expect(sundayAt("01:30", "2026-11-01T04:00:00Z")).toEqual(["2026-11-01T05:30:00.000Z"]);
  });

  it("has thirty times in a month of daily posts, clock change included", () => {
    const times = { weekdays: EVERY_DAY, time: "09:15", timeZone: "Europe/London" };
    expect(postingSlots(times, new Date("2026-03-10T20:00:00Z"), PLAN_DAYS)).toHaveLength(30);
  });
});

describe("moveLateItems", () => {
  const times = { weekdays: EVERY_DAY, time: "12:00", timeZone: "UTC" };
  const now = new Date("2026-12-12T13:00:00Z");

  it("gives late videos the first free times, in their old order", () => {
    const items = [
      { id: "b", postAt: "2026-12-11T12:00:00.000Z" },
      { id: "a", postAt: "2026-12-10T12:00:00.000Z" },
      { id: "c", postAt: "2026-12-13T12:00:00.000Z" },
    ];
    expect(moveLateItems(items, times, now)).toEqual([
      { id: "a", postAt: new Date("2026-12-14T12:00:00Z") },
      { id: "b", postAt: new Date("2026-12-15T12:00:00Z") },
    ]);
  });

  it("leaves a plan without late videos alone", () => {
    expect(moveLateItems([{ id: "a", postAt: "2026-12-13T12:00:00.000Z" }], times, now)).toEqual([]);
  });
});

describe("canPlanNextMonth", () => {
  it("opens in the plan's last week", () => {
    const now = new Date("2026-12-12T00:00:00Z");
    expect(canPlanNextMonth("2026-12-18T00:00:00Z", now)).toBe(true);
    expect(canPlanNextMonth("2026-12-01T00:00:00Z", now)).toBe(true);
    expect(canPlanNextMonth("2026-12-30T00:00:00Z", now)).toBe(false);
  });
});

describe("isTimeZone", () => {
  it("knows real zones only", () => {
    expect(isTimeZone("Asia/Karachi")).toBe(true);
    expect(isTimeZone("Mars/Olympus")).toBe(false);
  });
});
