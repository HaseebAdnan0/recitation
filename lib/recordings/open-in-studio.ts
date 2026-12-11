"use client";

import type { AlignmentResult, StudioSource, TimelineSegment, VerseTiming } from "@/lib/types";
import { downloadRecitation, extractSpeechPieces } from "@/lib/clips/media";
import { nextSegmentId, timingsToSegments } from "@/lib/clips/to-segments";
import { isAllowedProxyHost, proxied } from "@/lib/proxy-hosts";
import { recordingHeading } from "@/lib/recordings/labels";
import type { Recording, RecordingKind } from "@/lib/recordings/types";
import { registerLocalMedia } from "@/lib/render/media";

/** Longer recordings take too long to download and transcribe in one go. */
const MAX_STUDIO_BYTES = 60_000_000;
const NOT_RECITATION: RecordingKind[] = ["dua", "sermon", "talk"];

export function canOpenInStudio({ kind, bytes, audioUrl }: Recording): boolean {
  return !NOT_RECITATION.includes(kind) && (bytes ?? 0) <= MAX_STUDIO_BYTES && isAllowedProxyHost(audioUrl);
}

export interface StudioRecording {
  surahNumber: number;
  source: StudioSource;
  segments: TimelineSegment[];
  title: string;
}

async function detectTimings(file: File): Promise<VerseTiming[]> {
  const body = new FormData();
  for (const piece of await extractSpeechPieces(file)) {
    body.append("audio", piece.audio);
    body.append("offsetMs", String(piece.offsetMs));
  }
  const res = await fetch("/api/align", { method: "POST", body });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? "Finding the ayahs failed. Try again.");
  }
  const aligned = (await res.json()) as AlignmentResult;
  return aligned.passages?.flatMap((p) => p.verses) ?? aligned.verses;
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
  const timings = await detectTimings(file);
  const sourceId = nextSegmentId("src");
  const segments = timingsToSegments(timings, sourceId, { clipId: nextSegmentId("clip") });
  if (segments.length === 0) throw new Error("No ayahs were found in this recording.");

  const url = URL.createObjectURL(file);
  registerLocalMedia(url, file);
  return {
    surahNumber: segments[0].surah,
    source: { id: sourceId, kind: "custom", url, name: title, availableTimings: timings },
    segments,
    title,
  };
}
