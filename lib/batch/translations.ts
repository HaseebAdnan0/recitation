import type { BatchJob } from "@/lib/batch/jobs";
import { getChapterTranslation } from "@/lib/quran/api";

/** The text of a video in its own translation, by verse key. */
export async function translationsOf({ segments, translationId }: BatchJob): Promise<Map<string, string> | null> {
  if (translationId === undefined) return null;
  const surahs = [...new Set(segments.map(({ surah }) => surah))];
  const chapters = surahs.map(async (surah) => {
    const byAyah = await getChapterTranslation(surah, translationId);
    return [...byAyah].map(([ayah, text]): [string, string] => [`${surah}:${ayah}`, text]);
  });
  const loaded = await Promise.all(chapters).catch(() => {
    throw new Error("The translation failed to load. Check your connection and try again.");
  });
  return new Map(loaded.flat());
}
