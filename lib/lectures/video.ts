// ─────────────────────────────────────────────────────────────────────────
// A captioned video of a talk, drawn by the Studio's renderer: each caption
// is a screen: the Arabic above, its translation below, and quoted ayahs as
// the Studio draws any ayah. Pure (no DOM, no I/O).
// ─────────────────────────────────────────────────────────────────────────

import { quoteText, type AyahLibrary } from "@/lib/lectures/ayah-text";
import type { LectureCaption } from "@/lib/lectures/captions";
import { MACHINE_TRANSLATION, machineTranslationOn, type CaptionTrack } from "@/lib/lectures/srt";
import { scriptArabic } from "@/lib/render/arabic-fonts";
import { compileTimeline } from "@/lib/render/audio-fades";
import type { TextContent } from "@/lib/render/draw";
import type { ExportInput } from "@/lib/render/export-shared";
import type { BackgroundAsset, StudioConfig } from "@/lib/types";

const SOURCE_ID = "talk";
const BLANK: TextContent = { arabic: "" };

interface CaptionScreen {
  startMs: number;
  endMs: number;
  content: TextContent;
}

function contentOf(caption: LectureCaption, track: CaptionTrack, library: AyahLibrary): TextContent {
  if (!caption.quote) {
    const translation = machineTranslationOn(caption, track);
    return { arabic: caption.text, translation, reference: translation && MACHINE_TRANSLATION };
  }
  const ayah = quoteText(caption.quote, library);
  if (!ayah || (track === "translated" && !ayah.translation)) throw new Error("The ayahs did not load. Try again.");
  const plain = ayah.words.map(({ textUthmani }) => textUthmani);
  return {
    arabic: ayah.arabic,
    ...scriptArabic(plain, ayah.words.map(({ script }) => script), "uthmani"),
    translation: track === "translated" ? ayah.translation : undefined,
    reference: ayah.reference,
  };
}

/** Screens covering the whole talk, blank between captions. */
export function captionScreens(
  captions: LectureCaption[],
  track: CaptionTrack,
  library: AyahLibrary,
  durationMs: number,
): CaptionScreen[] {
  const screens: CaptionScreen[] = [];
  let cursor = 0;
  for (const caption of [...captions].sort((a, b) => a.startMs - b.startMs)) {
    const startMs = Math.max(cursor, caption.startMs);
    const endMs = Math.min(durationMs, caption.endMs);
    if (endMs <= startMs) continue;
    if (startMs > cursor) screens.push({ startMs: cursor, endMs: startMs, content: BLANK });
    screens.push({ startMs, endMs, content: contentOf(caption, track, library) });
    cursor = endMs;
  }
  if (cursor < durationMs) screens.push({ startMs: cursor, endMs: durationMs, content: BLANK });
  return screens;
}

export function lectureExport({
  screens,
  config,
  audioUrl,
  background,
  fileName,
}: {
  screens: CaptionScreen[];
  config: StudioConfig;
  audioUrl: string;
  background: BackgroundAsset | null;
  fileName: string;
}): ExportInput {
  // One segment id keeps the whole talk one stretch of audio, pauses included.
  const timeline = compileTimeline(
    screens.map(({ startMs, endMs }, i) => ({
      verseKey: String(i),
      surah: 0,
      number: i,
      startMs,
      endMs,
      sourceId: SOURCE_ID,
      segmentId: SOURCE_ID,
    })),
  );
  return {
    config,
    audioUrl,
    audioUrls: { [SOURCE_ID]: audioUrl },
    background,
    verses: screens.map(({ content }) => content),
    timeline,
    compiledTimeline: timeline,
    fileName,
  };
}
