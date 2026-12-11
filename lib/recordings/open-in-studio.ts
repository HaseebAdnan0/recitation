"use client";

import type { StudioSource, TimelineSegment } from "@/lib/types";
import { detectAyahs } from "@/lib/clips/detect-ayahs";
import { downloadRecitation } from "@/lib/clips/media";
import { nextSegmentId, timingsToSegments } from "@/lib/clips/to-segments";
import { isAllowedProxyHost, proxied } from "@/lib/proxy-hosts";
import { recordingHeading } from "@/lib/recordings/labels";
import type { Recording, RecordingKind } from "@/lib/recordings/types";
import { registerLocalMedia } from "@/lib/render/media";

/** Longer recordings take too long to download and transcribe in one go. */
const MAX_STUDIO_BYTES = 60_000_000;
const NOT_RECITATION: RecordingKind[] = ["dua", "sermon", "talk"];

/** Why a recording can't be opened in the Studio, or null if it can. */
export function studioLimit({ kind, bytes, audioUrl }: Recording): string | null {
  if (NOT_RECITATION.includes(kind)) return "Listen only";
  if ((bytes ?? 0) > MAX_STUDIO_BYTES) return "Too long for Studio";
  return isAllowedProxyHost(audioUrl) ? null : "Listen only";
}

export interface StudioRecording {
  surahNumber: number;
  source: StudioSource;
  segments: TimelineSegment[];
  title: string;
}

/** Fetch a recording and find which ayahs are recited in it, and when. */
export async function prepareForStudio(
  recording: Recording,
  onStatus: (message: string) => void,
): Promise<StudioRecording> {
  const title = recordingHeading(recording);
  onStatus("Downloading…");
  // The source sends no CORS headers, so reading its audio has to go through our proxy.
  const file = await downloadRecitation(proxied(recording.audioUrl), `${title}.mp3`);

  onStatus("Finding ayahs…");
  const { timings, durationMs } = await detectAyahs(file);
  const sourceId = nextSegmentId("src");
  const segments = timingsToSegments(timings, sourceId, { clipId: nextSegmentId("clip") });
  if (segments.length === 0) throw new Error("No ayahs were found in this recording.");

  const url = URL.createObjectURL(file);
  registerLocalMedia(url, file);
  return {
    surahNumber: segments[0].surah,
    source: { id: sourceId, kind: "custom", url, name: title, durationMs, availableTimings: timings },
    segments,
    title,
  };
}
