// ─────────────────────────────────────────────────────────────────────────
// From the segments and settings of a Studio project to what the preview and
// the exporters draw. Pure (no DOM, no I/O).
// ─────────────────────────────────────────────────────────────────────────

import { getSurah } from "@/lib/quran/api";
import { scriptArabic } from "@/lib/render/arabic-fonts";
import { compileTimeline, type CompiledTimeline } from "@/lib/render/audio-fades";
import { placeBackgrounds, type PlacedBackground } from "@/lib/render/backgrounds";
import type { TextContent } from "@/lib/render/draw";
import type { ExportInput } from "@/lib/render/export-shared";
import { buildPhraseScreens, heardWords } from "@/lib/render/phrases";
import { buildScreens, type Screen } from "@/lib/render/screens";
import type { SpokenClips } from "@/lib/spoken/clips";
import { withSpokenScreens } from "@/lib/spoken/screens";
import type { ArabicScript, Ayah, StudioConfig, StudioSource, TimelineSegment } from "@/lib/types";

/** What a project says and where its audio comes from. */
export interface VideoContent {
  segments: TimelineSegment[];
  sources: Record<string, StudioSource>;
  /** Ayahs with their words, by verse key. */
  ayahs: Map<string, Ayah>;
  translations: Map<string, string> | null;
  /** The translation read aloud after each ayah, when there is a voice. */
  spoken?: SpokenClips | null;
}

/** One screen's words, with the ayah they belong to. */
export interface DisplayVerse extends TextContent {
  number: number;
  verseKey: string;
}

/** The ayah's text, cut to words `from..to` when the segment is trimmed there. */
function ayahText(ayah: Ayah | undefined, from: number | null | undefined, to: number | null | undefined): string {
  if (!ayah) return "";
  if ((from == null && to == null) || !ayah.words?.length) return ayah.arabic;
  return ayah.words
    .filter((w) => w.position >= (from ?? 1) && w.position <= (to ?? Infinity))
    .map((w) => w.textUthmani)
    .join(" ");
}

/** The screens in exact timeline order, repeats and combined clips included. */
export function projectScreens(content: VideoContent, textSplit: StudioConfig["textSplit"]): Screen[] {
  const recited = recitedScreens(content, textSplit);
  return content.spoken ? withSpokenScreens(recited, { ...content, clips: content.spoken }) : recited;
}

function recitedScreens(
  { segments, sources, ayahs, translations }: VideoContent,
  textSplit: StudioConfig["textSplit"],
): Screen[] {
  const spoken = new Map(Object.values(sources).map((source) => [source.id, source.spoken ?? []]));
  if (textSplit === "phrase") return buildPhraseScreens(segments, { ayahs, translations, spoken });
  return buildScreens(
    segments.map((seg) => {
      const ayah = ayahs.get(seg.verseKey);
      return {
        timing: {
          verseKey: seg.verseKey,
          number: seg.ayah,
          startMs: seg.startMs,
          endMs: seg.endMs,
          words: seg.words,
        },
        words: ayah?.words,
        end: ayah?.end,
        arabic: ayahText(ayah, seg.startWord, seg.endWord),
        translation: translations?.get(seg.verseKey),
        heard: heardWords(seg, { spoken }),
        fromWord: seg.startWord,
        toWord: seg.endWord,
        surah: seg.surah,
        sourceId: seg.sourceId,
        segmentId: seg.id,
        clipId: seg.clipId,
      };
    }),
    { preserveOrder: true },
  );
}

export function projectTimeline(
  screens: Screen[],
  sources: Record<string, StudioSource>,
  { fades, highlightWords }: Pick<StudioConfig, "fades" | "highlightWords">,
): CompiledTimeline {
  const durations = new Map(
    Object.values(sources).flatMap(({ id, durationMs }): Array<[string, number]> =>
      durationMs && durationMs > 0 ? [[id, durationMs]] : [],
    ),
  );
  const inputs = screens.map((s) => ({
    verseKey: s.verseKey,
    surah: s.surah ?? 1,
    number: s.number,
    startMs: s.startMs,
    endMs: s.endMs,
    sourceId: s.sourceId ?? Object.keys(sources)[0] ?? "primary",
    segmentId: s.segmentId ?? s.verseKey,
    clipId: s.clipId,
    continues: s.continues,
    isSpoken: s.isSpoken,
    wordTimes: highlightWords ? s.wordTimes : undefined,
  }));
  return compileTimeline(inputs, fades, durations);
}

export function projectVerses(screens: Screen[], script: ArabicScript): DisplayVerse[] {
  return screens.map(({ number, verseKey, surah, arabic, arabicWords, scriptWords, translation }) => ({
    number,
    verseKey,
    arabic,
    ...scriptArabic(arabicWords, scriptWords, script),
    translation,
    reference: `${getSurah(surah ?? 0)?.nameSimple ?? ""} ${verseKey}`.trim(),
  }));
}

/** The parts of an export that follow from the text, its times and the settings. */
export function exportScene(
  config: StudioConfig,
  verses: TextContent[],
  compiled: CompiledTimeline,
  backgroundRuns: PlacedBackground[],
  endScreenMs: number | undefined,
): Pick<ExportInput, "config" | "background" | "backgroundRuns" | "verses" | "timeline" | "compiledTimeline"> {
  const timeline = endScreenMs === undefined ? compiled : { ...compiled, endScreenMs };
  // Runs are decoded a frame at a time, at full size. A single looping video otherwise sits in memory, made smaller.
  const isLargeVideo = config.resolution === "2160p" && backgroundRuns[0]?.background?.type === "video";
  return {
    config,
    background: backgroundRuns[0]?.background ?? null,
    backgroundRuns: backgroundRuns.length > 1 || isLargeVideo ? backgroundRuns : undefined,
    verses,
    timeline,
    compiledTimeline: timeline,
  };
}

/** Another video in the style of `style`, laid out again for its own ayahs and shape. */
export function restyledExport(
  style: ExportInput,
  content: VideoContent,
  {
    aspectRatio,
    fileName,
    translationId = style.config.translationId,
  }: { aspectRatio: StudioConfig["aspectRatio"]; fileName: string; translationId?: number },
): ExportInput {
  const config: StudioConfig = { ...style.config, aspectRatio, translationId, platform: undefined };
  const readsAnotherTranslation = translationId !== style.config.translationId;
  const screens = projectScreens(readsAnotherTranslation ? { ...content, spoken: null } : content, config.textSplit);
  const compiled = projectTimeline(screens, content.sources, config);
  const runs = placeBackgrounds(config.backgrounds, compiled.durationMs, config.loopBackgrounds);
  const verses = projectVerses(screens, config.arabicScript);
  return { ...style, ...exportScene(config, verses, compiled, runs, style.timeline.endScreenMs), fileName };
}
