// ─────────────────────────────────────────────────────────────────────────
// Which videos a batch makes: one for each size, or for each size, translation
// and few ayahs. Pure + unit-testable.
// ─────────────────────────────────────────────────────────────────────────

import { segmentsLabel, segmentsOfTimings, type AyahSegment } from "@/lib/quran/segments";
import { getSurah, getTranslation } from "@/lib/quran/api";
import { translationLabel } from "@/lib/quran/languages";
import type { AspectRatio, StudioSource, TimelineSegment } from "@/lib/types";

/** They are made one at a time on the user's own computer, so a longer queue would tie it up for hours. */
export const MAX_BATCH_VIDEOS = 40;
/** Passages named in a file name before the rest are left out. */
const MAX_PASSAGES_IN_NAME = 3;

export interface BatchJob {
  id: string;
  /** Such as "Al-Fatihah 1 to 3". */
  label: string;
  fileName: string;
  aspectRatio: AspectRatio;
  segments: TimelineSegment[];
  /** The project's own translation when left out. */
  translationId?: number;
  /** Such as "Urdu". */
  language?: string;
}

/** Whether every ayah's audio and times come from the reciter library, not from an upload. */
export function canSplit(segments: TimelineSegment[], sources: Record<string, StudioSource>): boolean {
  const isFromLibrary = (source: StudioSource | undefined) =>
    source !== undefined && (source.kind !== "custom" || source.hasPublishedTimes === true);
  return countAyahs(segments) > 1 && segments.every(({ sourceId }) => isFromLibrary(sources[sourceId]));
}

export function countAyahs(segments: TimelineSegment[]): number {
  return new Set(segments.map(({ verseKey }) => verseKey)).size;
}

/**
 * Cut a timeline into videos of up to `ayahsPerVideo` ayahs, or keep it whole.
 * A repeated ayah stays with its first time, and a jump to another passage
 * starts a new video.
 */
export function splitByAyahs(segments: TimelineSegment[], ayahsPerVideo: number | null): TimelineSegment[][] {
  if (segments.length === 0) return [];
  if (ayahsPerVideo === null) return [segments];
  const videos: TimelineSegment[][] = [];
  for (const segment of segments) {
    const video = videos.at(-1);
    const previous = video?.at(-1);
    const isRepeat = previous?.verseKey === segment.verseKey;
    const isNext = previous?.surah === segment.surah && previous.ayah + 1 === segment.ayah;
    if (video && (isRepeat || (isNext && countAyahs(video) < ayahsPerVideo))) video.push(segment);
    else videos.push([segment]);
  }
  return videos;
}

/** The ayahs recited, with one said twice in a row counted once. */
function passagesOf(segments: TimelineSegment[]): AyahSegment[] {
  const said = segments.filter(({ verseKey }, i) => verseKey !== segments[i - 1]?.verseKey);
  return segmentsOfTimings(said.map(({ verseKey, ayah, startMs, endMs }) => ({ verseKey, number: ayah, startMs, endMs })));
}

/** Such as "Al-Fatihah_1-7_9x16". */
export function videoName(segments: TimelineSegment[], aspectRatio: AspectRatio): string {
  const passages = passagesOf(segments);
  const named = passages.slice(0, MAX_PASSAGES_IN_NAME).map(({ surah, fromAyah, toAyah }) => {
    const name = getSurah(surah)?.nameSimple ?? `Surah ${surah}`;
    const ayahs = fromAyah === toAyah ? fromAyah : `${fromAyah}-${toAyah}`;
    return `${name.replace(/'/g, "").replace(/[^\w-]+/g, "-")}_${ayahs}`;
  });
  const more = passages.length > MAX_PASSAGES_IN_NAME ? ["and-more"] : [];
  return [...named, ...more, aspectRatio.replace(":", "x")].join("_");
}

/** Letters every system allows in a file name, so "Muhamed Mehanović" becomes "Muhamed-Mehanovic". */
function fileNamePart(text: string): string {
  const plain = text.normalize("NFD").replace(/[\p{M}'’]/gu, "");
  return plain.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "");
}

/** The videos to make from one timeline. */
export function planJobs(
  segments: TimelineSegment[],
  { ayahsPerVideo, ...versions }: { sizes: AspectRatio[]; ayahsPerVideo: number | null; translationIds?: number[] },
): BatchJob[] {
  return jobsForVideos(splitByAyahs(segments, ayahsPerVideo), versions);
}

/** Every video to make, all of one size, then of one translation, before the next. No two share a file name. */
export function jobsForVideos(
  videos: TimelineSegment[][],
  { sizes, translationIds }: { sizes: AspectRatio[]; translationIds?: number[] },
): BatchJob[] {
  const timesUsed = new Map<string, number>();
  const translations = translationIds?.flatMap((id) => getTranslation(id) ?? []);
  const languages = translations?.map((translation) => ({
    translationId: translation.id,
    language: translationLabel(translation, translations),
  })) ?? [{}];
  const versions = sizes.flatMap((aspectRatio) => languages.map((language) => ({ aspectRatio, ...language })));
  return versions.flatMap(({ aspectRatio, ...version }: Pick<BatchJob, "aspectRatio" | "translationId" | "language">) =>
    videos.map((video) => {
      const baseName = videoName(video, aspectRatio);
      const name = version.language ? `${baseName}_${fileNamePart(version.language)}` : baseName;
      const used = (timesUsed.get(name) ?? 0) + 1;
      timesUsed.set(name, used);
      const uniqueName = used > 1 ? `${name}_${used}` : name;
      return {
        id: uniqueName,
        label: segmentsLabel(passagesOf(video)),
        fileName: `${uniqueName}.mp4`,
        aspectRatio,
        segments: video,
        ...version,
      };
    }),
  );
}
