export interface HijriDate {
  year: number;
  month: number;
  day: number;
}

/** A calendar day, as "2026-12-10". */
export type IsoDay = string;

const DAY_MS = 86_400_000;
/** A stated Hijri date further than this from the Gregorian one next to it is a typo. */
const MOON_SIGHTING_DAYS = 2;

const GREGORIAN_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_NAME = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
const DAY_FIRST = new RegExp(`(\\d{1,2})\\s*(?:st|nd|rd|th|nc)?\\s+${MONTH_NAME}\\.?,?\\s+(20\\d\\d)`, "i");
const MONTH_FIRST = new RegExp(`\\b${MONTH_NAME}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d\\d)`, "i");

const HIJRI_MONTHS: RegExp[] = [
  /muharram/i, /saf+ar/i, /rab\S* (?:al|ul)\S* ?aw+al|rab\S* i\b/i, /rab\S* (?:ath|al|ul|at)\S* ?(?:than|akh|than)/i,
  /jum\S* (?:al|ul)\S* ?(?:aw+al|ula|oola)/i, /jum\S* (?:ath|al|ul|at)\S* ?(?:tha|akh)/i,
  /rajab/i, /sha'?a?b/i, /ramad/i, /shaw+a+l/i, /(?:dh|z)ul\S* ?q/i, /(?:dh|z)ul\S* ?h/i,
];

const umAlQura = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
  timeZone: "UTC",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

function isoDay(year: number, month: number, day: number): IsoDay | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 ? date.toISOString().slice(0, 10) : null;
}

export function gregorianDay(text: string): IsoDay | null {
  const monthNumber = (name: string) => GREGORIAN_MONTHS.indexOf(name.toLowerCase()) + 1;
  const dayFirst = text.match(DAY_FIRST);
  if (dayFirst) return isoDay(Number(dayFirst[3]), monthNumber(dayFirst[2]), Number(dayFirst[1]));
  const monthFirst = text.match(MONTH_FIRST);
  return monthFirst && isoDay(Number(monthFirst[3]), monthNumber(monthFirst[1]), Number(monthFirst[2]));
}

/** The date in Makkah's official calendar. The Islamic day begins at sunset. */
export function hijriOn(day: IsoDay, afterSunset: boolean): HijriDate {
  const time = Date.parse(day) + (afterSunset ? DAY_MS : 0);
  const parts = new Map(umAlQura.formatToParts(time).map(({ type, value }) => [type, Number.parseInt(value, 10)]));
  return { year: parts.get("year") ?? 0, month: parts.get("month") ?? 0, day: parts.get("day") ?? 0 };
}

function statedHijri(text: string): HijriDate | null {
  const match = text.match(/(\d{1,2})\s*(?:st|nd|rd|th|nc)?\s+([a-z'’ -]+?)\s*,?\s*(14\d\d)/i);
  if (!match) return null;
  const month = HIJRI_MONTHS.findIndex((pattern) => pattern.test(match[2].replace(/[’-]/g, " "))) + 1;
  const day = Number(match[1]);
  return month && day >= 1 && day <= 30 ? { year: Number(match[3]), month, day } : null;
}

const approximateDays = ({ year, month, day }: HijriDate) => year * 354.37 + month * 29.53 + day;

/** The Hijri date a title states, or the one its Gregorian date falls on. */
export function hijriDate(title: string, day: IsoDay | null, afterSunset: boolean): HijriDate | null {
  const stated = statedHijri(title);
  if (!day) return stated;
  const actual = hijriOn(day, afterSunset);
  const agrees = stated && Math.abs(approximateDays(stated) - approximateDays(actual)) <= MOON_SIGHTING_DAYS;
  return agrees ? stated : actual;
}
