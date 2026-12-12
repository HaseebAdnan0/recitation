import { getSurah } from "@/lib/quran/api";
import type { IsoDay } from "@/lib/recordings/haramain/dates";
import { unbrokenVerses, type Passage } from "@/lib/recordings/haramain/passages";
import type { Recording } from "@/lib/recordings/types";

/** A prayer that was just led in Makkah or Madinah. */
export interface HaramPrayer {
  recording: Recording;
  date: IsoDay;
  passages: Passage[];
}

export interface PrayerDay {
  date: IsoDay;
  prayers: HaramPrayer[];
}

/** "Ya-Sin 1-35", or "Al-Ma'arij, An-Nasr". */
export function passagesLabel(passages: Passage[]): string {
  const verses = unbrokenVerses(passages);
  const shown: Passage[] = verses ? [{ surah: verses[0], ayahs: [verses[1], verses[2]] }] : passages;
  return shown
    .map(({ surah, ayahs }) => {
      const name = getSurah(surah)?.nameSimple ?? `Surah ${surah}`;
      if (!ayahs) return name;
      return `${name} ${ayahs[0] === ayahs[1] ? ayahs[0] : ayahs.join("-")}`;
    })
    .join(", ");
}

export function dayLabel(date: IsoDay, style: "long" | "short"): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: style, day: "numeric", month: style, timeZone: "UTC" }).format(
    new Date(date),
  );
}

/** Newest day first, each day's prayers newest first. */
export function groupByDay(prayers: HaramPrayer[]): PrayerDay[] {
  const days = new Map<IsoDay, HaramPrayer[]>();
  for (const prayer of prayers) days.set(prayer.date, [...(days.get(prayer.date) ?? []), prayer]);
  return [...days].sort(([a], [b]) => b.localeCompare(a)).map(([date, onDay]) => ({ date, prayers: onDay }));
}
