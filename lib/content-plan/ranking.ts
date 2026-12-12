// What posted videos add up to. Videos without numbers are left out, never guessed.

import type { PostedVideo } from "@/lib/content-plan/types";
import { getSurah } from "@/lib/quran/api";

const SECOND_MS = 1000;
const LENGTHS = [
  { label: "Up to 30 seconds", maxMs: 30 * SECOND_MS },
  { label: "30 to 60 seconds", maxMs: 60 * SECOND_MS },
  { label: "1 to 3 minutes", maxMs: 180 * SECOND_MS },
  { label: "Over 3 minutes", maxMs: Infinity },
];

export interface Ranked {
  label: string;
  videos: number;
  averageViews: number;
}

export interface Totals {
  posted: number;
  /** Null when no video has the number. */
  views: number | null;
  likes: number | null;
}

type LabelOf = (video: PostedVideo) => string | null;

export const surahOf: LabelOf = ({ passage }) => (passage && getSurah(passage.surah)?.nameSimple) || null;
export const reciterOf: LabelOf = ({ reciter }) => reciter;
export const lengthOf: LabelOf = ({ durationMs }) =>
  durationMs === null ? null : (LENGTHS.find(({ maxMs }) => durationMs <= maxMs)?.label ?? null);

/** Groups of videos by average views, best first. */
export function rankByViews(videos: PostedVideo[], labelOf: LabelOf): Ranked[] {
  const groups = new Map<string, number[]>();
  for (const video of videos) {
    const label = labelOf(video);
    if (label === null || video.views === null) continue;
    groups.set(label, [...(groups.get(label) ?? []), video.views]);
  }
  return [...groups]
    .map(([label, views]) => ({
      label,
      videos: views.length,
      averageViews: Math.round(views.reduce((sum, n) => sum + n, 0) / views.length),
    }))
    .sort((a, b) => b.averageViews - a.averageViews || a.label.localeCompare(b.label));
}

function sumOf(numbers: Array<number | null>): number | null {
  const known = numbers.filter((n) => n !== null);
  return known.length > 0 ? known.reduce((sum, n) => sum + n, 0) : null;
}

export function totalsOf(videos: PostedVideo[]): Totals {
  return {
    posted: videos.length,
    views: sumOf(videos.map(({ views }) => views)),
    likes: sumOf(videos.map(({ likes }) => likes)),
  };
}
