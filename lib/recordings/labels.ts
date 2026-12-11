import { getSurah } from "@/lib/quran/api";
import { KIND_LABELS, PRAYER_LABELS, type Recording } from "@/lib/recordings/types";

const HIJRI_MONTHS = [
  "Muharram", "Safar", "Rabi I", "Rabi II", "Jumada I", "Jumada II",
  "Rajab", "Shaban", "Ramadan", "Shawwal", "Dhul Qadah", "Dhul Hijjah",
];

const ARABIC = /\p{Script=Arabic}/u;

/** The source's Arabic names for complete Qurans, by interface language. */
const SET_LABELS = {
  en: {
    "المصحف المرتل": "Murattal Mushaf",
    "مصحف الشيخ ياسر الدوسري | إنتاج المركز السعودي للتلاوات القرآنية": "Saudi Quranic Recitations Center Mushaf",
    "مصحف الحرم المكي": "Makkah Haram Mushaf",
    "الختمة المرتلة ( مصحف المقارئ القرآنية)": "Murattal Khatmah (Al-Maqari Al-Quraniyyah)",
    "مصحف الشيخ ياسر الدوسري (مصحف الأجزاء)": "Mushaf Divided by Juz",
  },
} satisfies Record<string, Record<string, string>>;

export function setLabel(set: string, language: keyof typeof SET_LABELS = "en"): string {
  const labels: Record<string, string> = SET_LABELS[language];
  return labels[set] ?? set;
}

function surahName(number: number): string {
  return getSurah(number)?.nameSimple ?? `Surah ${number}`;
}

/** English heading, e.g. "Ali 'Imran, ayah 106". */
export function recordingHeading({ surahs, verses, kind, title }: Recording): string {
  if (verses && surahs.length <= 1) {
    const [surah, from, to] = verses;
    return `${surahName(surah)}, ${from === to ? `ayah ${from}` : `ayahs ${from} to ${to}`}`;
  }
  if (surahs.length > 0) return surahs.map(surahName).join(", ");
  return ARABIC.test(title) ? KIND_LABELS[kind] : title;
}

/** A source's title, without the English it often repeats the Arabic in. */
export function sourceTitle(title: string): string {
  const parts = title.split("|").map((part) => part.trim());
  const arabic = parts.filter((part) => ARABIC.test(part));
  return (arabic.length > 0 ? arabic : parts).join(" | ");
}

/** When it was recited, e.g. "Maghrib, 7 Muharram 1448". */
export function recordingOccasion({ prayer, year, month, day, night }: Recording): string {
  const monthName = month ? HIJRI_MONTHS[month - 1] : null;
  const date = [day, monthName, year].filter(Boolean).join(" ");
  return [prayer && PRAYER_LABELS[prayer], date, night && !day && `night ${night}`].filter(Boolean).join(", ");
}
