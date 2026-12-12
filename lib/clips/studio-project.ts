"use client";

import type { BackgroundAsset, RecitedPassage, StudioSource, TimelineSegment } from "@/lib/types";
import type { Analysis } from "@/lib/clips/analyse-upload";
import { videoPoster } from "@/lib/clips/media";
import type { Clip } from "@/lib/clips/score";
import { clipToSegments, nextSegmentId } from "@/lib/clips/to-segments";
import { getSurah } from "@/lib/quran/api";
import type { StoredClipSuggestion } from "@/lib/store";

/** A whole recording as the Studio plays it. */
export function recordingSource(
  { file, url, reciterId }: { file: File; url: string; reciterId?: number },
  { passages, spoken, track }: Pick<Analysis, "passages" | "spoken" | "track">,
): StudioSource {
  const durationMs = Math.round(track.loudnessDb.length * track.hopSec * 1000);
  return {
    id: nextSegmentId("src"),
    kind: reciterId === undefined ? "custom" : "reciter",
    url,
    name: file.name,
    reciterId,
    durationMs: durationMs > 0 ? durationMs : undefined,
    availableTimings: passages.flatMap((p) => p.verses),
    spoken,
  };
}

/** The uploaded video itself, synced 1:1 with the full uncut recording, or null for audio files. */
export async function recordingVideo(file: File, url: string, posterMs: number): Promise<BackgroundAsset | null> {
  if (!file.type.startsWith("video/")) return null;
  const poster = await videoPoster(file, posterMs / 1000).catch(() => null);
  if (!poster) return null;
  return {
    id: `clip-${posterMs}`,
    source: "upload",
    type: "video",
    previewImage: poster.dataUrl,
    url,
    width: poster.width,
    height: poster.height,
    // Keep syncOffsetSec at 0 because timestamps stay in the original recording's coordinate space.
    syncOffsetSec: 0,
  };
}

export function segmentsOfClip(clip: Clip, passages: RecitedPassage[], sourceId: string): TimelineSegment[] {
  const passage = passages[clip.source];
  return passage ? clipToSegments(clip, passage.verses, sourceId) : [];
}

/**
 * One or more clips as a Studio project. The original recording stays whole, so
 * edges can still be extended and other clips combined inside the Studio.
 */
export function clipsProject({
  chosen,
  suggestions,
  passages,
  source,
}: {
  chosen: Clip[];
  suggestions: Clip[];
  passages: RecitedPassage[];
  source: StudioSource;
}): {
  surahNumber: number;
  sources: StudioSource[];
  segments: TimelineSegment[];
  title: string;
  clipSuggestions: StoredClipSuggestion[];
} {
  const segments = chosen.flatMap((clip) => segmentsOfClip(clip, passages, source.id));
  if (segments.length === 0) throw new Error("No ayah is recited between these times.");
  const firstSurah = getSurah(chosen[0].surah);
  return {
    surahNumber: chosen[0].surah,
    sources: [source],
    segments,
    title:
      chosen.length === 1 && firstSurah
        ? `${firstSurah.nameSimple} ${segments[0].ayah} to ${segments[segments.length - 1].ayah}`
        : `${chosen.length} combined clips`,
    clipSuggestions: suggestions.flatMap((clip) => {
      const passage = passages[clip.source];
      return passage ? [{ clip, sourceId: source.id, passageVerses: passage.verses }] : [];
    }),
  };
}
