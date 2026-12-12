"use client";

import type { StudioSource, TimelineSegment, VerseTiming } from "@/lib/types";
import { detectAyahs } from "@/lib/clips/detect-ayahs";
import { downloadRecitation } from "@/lib/clips/media";
import { nextSegmentId, timingsToSegments } from "@/lib/clips/to-segments";
import { isAllowedProxyHost, proxied } from "@/lib/proxy-hosts";
import { recordingHeading } from "@/lib/recordings/labels";
import type { Recording, RecordingKind } from "@/lib/recordings/types";
import { registerLocalMedia } from "@/lib/render/media";

/** The whole file is downloaded first, and a longer one would pass the monthly free minutes. */
const MAX_STUDIO_BYTES = 100_000_000;
const NOT_RECITATION: RecordingKind[] = ["dua", "sermon", "talk"];

/** Why a recording can't be opened in the Studio, or null if it can. */
export function studioLimit({ kind, bytes, audioUrl, timingsId }: Recording): string | null {
  if (NOT_RECITATION.includes(kind)) return "Listen only";
  if (!timingsId && (bytes ?? 0) > MAX_STUDIO_BYTES) return "Too long for Studio";
  return isAllowedProxyHost(audioUrl) ? null : "Listen only";
}

export interface StudioRecording {
  surahNumber: number;
  source: StudioSource;
  segments: TimelineSegment[];
  title: string;
}

/** A recording whose ayah times are published, so nothing has to be downloaded first. */
async function prepareTimed(recording: Recording): Promise<StudioRecording> {
  const res = await fetch(`/api/recordings/timings?id=${encodeURIComponent(recording.id)}`);
  const data = (await res.json().catch(() => null)) as { timings?: VerseTiming[]; error?: string } | null;
  if (!res.ok || !data?.timings?.length) throw new Error(data?.error ?? "The ayah times did not load. Try again.");
  return studioRecording(recording, data.timings, { url: proxied(recording.audioUrl), hasPublishedTimes: true });
}

function studioRecording(
  recording: Recording,
  timings: VerseTiming[],
  audio: Pick<StudioSource, "url" | "remoteUrl" | "spoken" | "durationMs" | "hasPublishedTimes">,
): StudioRecording {
  const title = recordingHeading(recording);
  const sourceId = nextSegmentId("src");
  const segments = timingsToSegments(timings, sourceId, { clipId: nextSegmentId("clip") });
  if (segments.length === 0) throw new Error("No ayahs were found in this recording.");
  return {
    surahNumber: segments[0].surah,
    source: { id: sourceId, kind: "custom", name: title, availableTimings: timings, ...audio },
    segments,
    title,
  };
}

/** Fetch a recording and find which ayahs are recited in it, and when. */
export async function prepareForStudio(
  recording: Recording,
  onStatus: (message: string) => void,
): Promise<StudioRecording> {
  if (recording.timingsId) {
    onStatus("Loading ayahs…");
    return prepareTimed(recording);
  }

  onStatus("Downloading…");
  // The source sends no CORS headers, so reading its audio has to go through our proxy.
  const remoteUrl = proxied(recording.audioUrl);
  const file = await downloadRecitation(remoteUrl, `${recordingHeading(recording)}.mp3`, { maxBytes: MAX_STUDIO_BYTES });

  onStatus("Finding ayahs…");
  const { timings, spoken, durationMs } = await detectAyahs(file);
  const url = URL.createObjectURL(file);
  registerLocalMedia(url, file);
  return studioRecording(recording, timings, { url, remoteUrl, spoken, durationMs });
}
