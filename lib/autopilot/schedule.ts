// When an autopilot's videos go out. Pure functions: no clock, no I/O.

import { range } from "@/lib/utils";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const DAYS_IN_WEEK = 7;

/** How far ahead an autopilot plans at a time. */
export const PLAN_DAYS = 30;
/** Once the plan ends within this many days, the next month can be planned. */
const PLAN_AHEAD_DAYS = 7;

export interface PostingTimes {
  /** 0 is Sunday. */
  weekdays: number[];
  /** Such as "18:30", in `timeZone`. */
  time: string;
  /** IANA name, such as "Asia/Karachi". */
  timeZone: string;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** How far a zone's clocks are ahead of UTC at a moment. */
function zoneOffsetMs(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(at);
  const read = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  const wall = Date.UTC(read("year"), read("month") - 1, read("day"), read("hour"), read("minute"), read("second"));
  return wall - Math.floor(at / 1000) * 1000;
}

/**
 * The moment a zone's clocks show `wall`, a time written as if it were UTC. A time the clocks skip
 * in spring moves on by what they skip, and one they show twice in autumn is the first.
 */
function momentOf(wall: number, timeZone: string): number {
  const offsetBefore = zoneOffsetMs(wall - DAY_MS, timeZone);
  const offsetAfter = zoneOffsetMs(wall + DAY_MS, timeZone);
  const shown = [wall - offsetBefore, wall - offsetAfter].filter((at) => at + zoneOffsetMs(at, timeZone) === wall);
  return shown.length > 0 ? Math.min(...shown) : wall - offsetBefore;
}

/** Every posting time after `from`, for `days` days. */
export function postingSlots({ weekdays, time, timeZone }: PostingTimes, from: Date, days: number): Date[] {
  const [hours, minutes] = time.split(":").map(Number);
  const localNow = from.getTime() + zoneOffsetMs(from.getTime(), timeZone);
  const localToday = Math.floor(localNow / DAY_MS) * DAY_MS;
  const until = addDays(from, days).getTime();
  return range(0, days)
    .map((day) => localToday + day * DAY_MS)
    .filter((date) => weekdays.includes(new Date(date).getUTCDay()))
    .map((date) => momentOf(date + (hours * 60 + minutes) * MINUTE_MS, timeZone))
    .filter((at) => at > from.getTime() && at <= until)
    .map((at) => new Date(at));
}

interface TimedItem {
  id: string;
  /** ISO time. */
  postAt: string;
}

/** New times for videos whose time has passed: the first ones no other video has. */
export function moveLateItems(items: TimedItem[], times: PostingTimes, now: Date): Array<{ id: string; postAt: Date }> {
  const isLate = ({ postAt }: TimedItem) => new Date(postAt) <= now;
  const late = items.filter(isLate).sort((a, b) => a.postAt.localeCompare(b.postAt));
  const taken = new Set(items.filter((item) => !isLate(item)).map(({ postAt }) => new Date(postAt).getTime()));
  // Every week has a slot or more, and the extra one covers a first week cut short.
  const weeks = late.length + taken.size + 1;
  const free = postingSlots(times, now, weeks * DAYS_IN_WEEK).filter((slot) => !taken.has(slot.getTime()));
  return late.map(({ id }, i) => ({ id, postAt: free[i] }));
}

/** Whether the plan ends soon enough to add the next month. */
export function canPlanNextMonth(plannedUntil: string, now: Date): boolean {
  return new Date(plannedUntil) <= addDays(now, PLAN_AHEAD_DAYS);
}
