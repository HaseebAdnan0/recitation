// The month view of planned and posted videos. Days are in the viewer's own time zone.

import type { PlanItem, PostedVideo } from "@/lib/content-plan/types";

const DAYS_IN_WEEK = 7;

export type CalendarEntry =
  | { kind: "plan"; id: string; at: string; item: PlanItem }
  | { kind: "posted"; id: string; at: string; video: PostedVideo };

const pad = (n: number) => String(n).padStart(2, "0");

/** The day a time falls on for the viewer, such as "2026-12-31". */
export function dayKey(time: string | Date): string {
  const date = new Date(time);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The first day of the month `step` months away. */
export function monthFrom(month: Date, step: number): Date {
  return new Date(month.getFullYear(), month.getMonth() + step, 1);
}

/** Whole weeks, Sunday first, covering the month. */
export function monthDays(month: Date): Date[] {
  const [year, index] = [month.getFullYear(), month.getMonth()];
  const lead = new Date(year, index, 1).getDay();
  const length = new Date(year, index + 1, 0).getDate();
  const shown = Math.ceil((lead + length) / DAYS_IN_WEEK) * DAYS_IN_WEEK;
  return Array.from({ length: shown }, (_, i) => new Date(year, index, 1 - lead + i));
}

/** Plans and posts together, soonest first. A plan whose post is listed is left out. */
export function calendarEntries(items: PlanItem[], posted: PostedVideo[]): CalendarEntry[] {
  const postedPlans = new Set(posted.map(({ planItemId }) => planItemId));
  return [
    ...items
      .filter(({ id }) => !postedPlans.has(id))
      .map((item): CalendarEntry => ({ kind: "plan", id: item.id, at: item.postAt, item })),
    ...posted.map((video): CalendarEntry => ({ kind: "posted", id: video.id, at: video.postedAt, video })),
  ].sort((a, b) => a.at.localeCompare(b.at));
}

export function groupByDay(entries: CalendarEntry[]): Map<string, CalendarEntry[]> {
  const days = new Map<string, CalendarEntry[]>();
  for (const entry of entries) {
    const key = dayKey(entry.at);
    days.set(key, [...(days.get(key) ?? []), entry]);
  }
  return days;
}

/** The same time of day on another day. */
export function moveToDay(time: string, day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  const moved = new Date(time);
  moved.setFullYear(year, month - 1, date);
  return moved.toISOString();
}

/** A time as a datetime-local field shows it. */
export function toLocalInput(time: string | Date): string {
  const date = new Date(time);
  return `${dayKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
