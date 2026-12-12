// Which passages an autopilot goes through. Pure data and functions.

import type { VideoPassage } from "@/lib/content-plan/types";
import { getSurah } from "@/lib/quran/api";
import { ayahCount, segmentLabel } from "@/lib/quran/segments";
import { range } from "@/lib/utils";

export const PASSAGE_SETS = ["juz-amma", "last-ten", "al-mulk", "al-kahf", "ya-sin", "rabbana", "surah"] as const;
export type PassageSet = (typeof PASSAGE_SETS)[number];

export const PASSAGE_SET_LABELS: Record<PassageSet, string> = {
  "juz-amma": "Juz Amma",
  "last-ten": "Last ten surahs",
  "al-mulk": "Surah Al-Mulk",
  "al-kahf": "Surah Al-Kahf",
  "ya-sin": "Surah Ya-Sin",
  rabbana: "Rabbana duas",
  surah: "Another surah",
};

export const FIRST_SURAH = 1;
export const LAST_SURAH = 114;

const SURAHS_OF_SET: Record<Exclude<PassageSet, "rabbana" | "surah">, number[]> = {
  "juz-amma": range(78, LAST_SURAH),
  "last-ten": range(105, LAST_SURAH),
  "al-mulk": [67],
  "al-kahf": [18],
  "ya-sin": [36],
};

/**
 * Duas of believers, prophets and angels that begin "Rabbana". Each first ayah was checked for the
 * word in Quran.com's Uthmani text. What the people of the Fire say, as in 23:107 and 33:68, is left out.
 */
const RABBANA_DUAS: VideoPassage[] = [
  { surah: 2, fromAyah: 127, toAyah: 129 },
  { surah: 2, fromAyah: 201, toAyah: 201 },
  { surah: 2, fromAyah: 250, toAyah: 250 },
  { surah: 2, fromAyah: 286, toAyah: 286 },
  { surah: 3, fromAyah: 8, toAyah: 9 },
  { surah: 3, fromAyah: 16, toAyah: 16 },
  { surah: 3, fromAyah: 53, toAyah: 53 },
  { surah: 3, fromAyah: 147, toAyah: 147 },
  { surah: 3, fromAyah: 191, toAyah: 194 },
  { surah: 7, fromAyah: 23, toAyah: 23 },
  { surah: 7, fromAyah: 126, toAyah: 126 },
  { surah: 10, fromAyah: 85, toAyah: 86 },
  { surah: 14, fromAyah: 37, toAyah: 38 },
  { surah: 14, fromAyah: 40, toAyah: 41 },
  { surah: 18, fromAyah: 10, toAyah: 10 },
  { surah: 23, fromAyah: 109, toAyah: 109 },
  { surah: 25, fromAyah: 65, toAyah: 66 },
  { surah: 25, fromAyah: 74, toAyah: 74 },
  { surah: 40, fromAyah: 7, toAyah: 9 },
  { surah: 59, fromAyah: 10, toAyah: 10 },
  { surah: 60, fromAyah: 5, toAyah: 5 },
  { surah: 66, fromAyah: 8, toAyah: 8 },
];

/** A surah in as few parts of up to `maxAyahs` as it takes, all of nearly the same length. */
export function splitSurah(surah: number, maxAyahs: number): VideoPassage[] {
  const total = ayahCount(surah);
  const parts = Math.ceil(total / maxAyahs);
  const startOf = (part: number) => Math.floor((part * total) / parts) + 1;
  return range(0, parts - 1).map((part) => ({ surah, fromAyah: startOf(part), toAyah: startOf(part + 1) - 1 }));
}

export interface PassageChoice {
  passageSet: PassageSet;
  /** The chosen surah when the set is "surah". Null otherwise. */
  surah: number | null;
  /** Longer surahs are split into several videos. */
  maxAyahs: number;
}

export function passagesOfSet({ passageSet, surah, maxAyahs }: PassageChoice): VideoPassage[] {
  if (passageSet === "rabbana") return RABBANA_DUAS;
  const surahs = passageSet === "surah" ? [surah ?? FIRST_SURAH] : SURAHS_OF_SET[passageSet];
  return surahs.flatMap((number) => splitSurah(number, maxAyahs));
}

const keyOf = ({ surah, fromAyah, toAyah }: VideoPassage) => `${surah}:${fromAyah}-${toAyah}`;

/** The next `count` passages, in order. None comes again before all the others had their turn. */
export function nextPassages(set: VideoPassage[], count: number, alreadyPlanned: VideoPassage[]): VideoPassage[] {
  if (set.length === 0) return [];
  const timesUsed = new Map(set.map((passage) => [keyOf(passage), 0]));
  const countUse = (key: string) => timesUsed.set(key, (timesUsed.get(key) ?? 0) + 1);
  for (const key of alreadyPlanned.map(keyOf)) if (timesUsed.has(key)) countUse(key);

  return Array.from({ length: count }, () => {
    const fewest = Math.min(...timesUsed.values());
    const next = set.find((passage) => timesUsed.get(keyOf(passage)) === fewest) ?? set[0];
    countUse(keyOf(next));
    return next;
  });
}

/** Such as "Surah An-Nas", or "Al-Mulk 1 to 10" for a part. */
export function passageTitle(passage: VideoPassage): string {
  const isWhole = passage.fromAyah === 1 && passage.toAyah === ayahCount(passage.surah);
  return isWhole ? `Surah ${getSurah(passage.surah)?.nameSimple ?? passage.surah}` : segmentLabel(passage);
}
