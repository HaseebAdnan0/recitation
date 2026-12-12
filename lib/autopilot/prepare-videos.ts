"use client";

import { reciterName, type Autopilot } from "@/lib/autopilot/types";
import { loadVideoStyle } from "@/lib/autopilot/video-style";
import { videoName, type BatchJob } from "@/lib/batch/jobs";
import { timingsToSegments } from "@/lib/clips/to-segments";
import type { PlanItem, VideoPassage } from "@/lib/content-plan/types";
import type { PlanId } from "@/lib/plans/plans";
import { proxied } from "@/lib/proxy-hosts";
import type { PostSubject } from "@/lib/publish/post-text";
import { getChapterAudio, getChapterTranslation, getChapterVerses, getReciter } from "@/lib/quran/api";
import { segmentReference } from "@/lib/quran/segments";
import type { VideoContent } from "@/lib/render/assemble-video";
import type { ExportInput } from "@/lib/render/exporter";
import { buildTimeline, END_SCREEN_MS } from "@/lib/render/timing";
import type { Ayah, StudioConfig, StudioSource, TimelineSegment } from "@/lib/types";
import { range } from "@/lib/utils";

/** Everything the batch pipeline needs to make an autopilot's videos. A job's id is its plan item's. */
export interface PreparedVideos {
  jobs: BatchJob[];
  style: ExportInput;
  content: VideoContent;
  /** What each video recites, by plan item id. */
  subjects: Map<string, PostSubject>;
}

interface SurahContent {
  source: StudioSource;
  ayahs: Ayah[];
  /** By ayah number. */
  translations: Map<number, string>;
}

async function loadSurah(surah: number, reciterId: number, { translationId }: StudioConfig): Promise<SurahContent> {
  const [audio, ayahs, translations] = await Promise.all([
    getChapterAudio(reciterId, surah),
    getChapterVerses(surah, { translationId: 0, words: true }),
    getChapterTranslation(surah, translationId),
  ]);
  return {
    source: {
      id: `surah-${surah}`,
      kind: "reciter",
      url: proxied(audio.audioUrl),
      name: reciterName(reciterId),
      reciterId,
      availableTimings: audio.timings,
    },
    ayahs,
    translations,
  };
}

function segmentsOf({ fromAyah, toAyah }: VideoPassage, { source }: SurahContent): TimelineSegment[] {
  const timings = source.availableTimings.filter(({ number }) => number >= fromAyah && number <= toAyah);
  if (timings.length !== toAyah - fromAyah + 1) throw new Error("This reciter has no ayah times for one of the videos.");
  return timingsToSegments(timings, source.id);
}

/** The day a video goes out on the viewer's calendar, such as "2026-12-14". */
function dayOf(postAt: string): string {
  return new Date(postAt).toLocaleDateString("en-CA");
}

function subjectOf(passage: VideoPassage, { translations }: SurahContent, reciterId: number): PostSubject {
  return {
    passage: segmentReference(passage),
    translation: range(passage.fromAyah, passage.toAyah)
      .map((ayah) => translations.get(ayah))
      .filter(Boolean)
      .join(" "),
    reciter: getReciter(reciterId)?.name ?? null,
  };
}

function contentOf(surahs: SurahContent[], segments: TimelineSegment[]): VideoContent {
  const ayahs = surahs.flatMap((surah) => surah.ayahs);
  const translated = surahs.flatMap((surah) =>
    surah.ayahs.flatMap(({ verseKey, number }): Array<[string, string]> => {
      const translation = surah.translations.get(number);
      return translation ? [[verseKey, translation]] : [];
    }),
  );
  return {
    segments,
    sources: Object.fromEntries(surahs.map(({ source }) => [source.id, source])),
    ayahs: new Map(ayahs.map((ayah) => [ayah.verseKey, ayah])),
    translations: new Map(translated),
  };
}

/** The look alone. The batch lays out each video's own text and backgrounds. */
function styleOf(config: StudioConfig, surahs: SurahContent[]): ExportInput {
  const audioUrls = Object.fromEntries(surahs.map(({ source }) => [source.id, source.url]));
  return {
    config,
    audioUrl: Object.values(audioUrls)[0] ?? "",
    audioUrls,
    background: null,
    verses: [],
    timeline: { ...buildTimeline([]), endScreenMs: config.showEndScreen ? END_SCREEN_MS : undefined },
  };
}

/** Load the style, and the text, audio address and ayah times of every video. */
export async function prepareVideos(
  autopilot: Autopilot,
  items: PlanItem[],
  plan: PlanId,
  signal: AbortSignal,
): Promise<PreparedVideos> {
  const { reciterId } = autopilot;
  const config = await loadVideoStyle(autopilot, plan);
  const surahs = new Map<number, SurahContent>();
  const jobs: BatchJob[] = [];
  const subjects = new Map<string, PostSubject>();

  for (const { id, title, postAt, passage } of items) {
    if (!passage) continue;
    const surah = surahs.get(passage.surah) ?? (await loadSurah(passage.surah, reciterId, config));
    signal.throwIfAborted();
    surahs.set(passage.surah, surah);
    const segments = segmentsOf(passage, surah);
    const fileName = `${dayOf(postAt)}_${videoName(segments, config.aspectRatio)}.mp4`;
    jobs.push({ id, label: title, fileName, aspectRatio: config.aspectRatio, segments });
    subjects.set(id, subjectOf(passage, surah, reciterId));
  }

  const loaded = [...surahs.values()];
  return {
    jobs,
    style: styleOf(config, loaded),
    content: contentOf(loaded, jobs.flatMap(({ segments }) => segments)),
    subjects,
  };
}
