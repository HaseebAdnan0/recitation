"use client";

import { nextSegmentId, timingsToSegments } from "@/lib/clips/to-segments";
import { proxied } from "@/lib/proxy-hosts";
import { recordingHeading } from "@/lib/recordings/labels";
import type { Recording, RecordingTimings } from "@/lib/recordings/types";
import type { StudioSource, TimelineSegment } from "@/lib/types";

export interface StudioRecording {
  surahNumber: number;
  source: StudioSource;
  segments: TimelineSegment[];
  title: string;
}

async function requestTimings(id: string): Promise<RecordingTimings> {
  const res = await fetch("/api/recordings/timings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  });
  const data = (await res.json().catch(() => null)) as (Partial<RecordingTimings> & { error?: string }) | null;
  if (!res.ok || !data?.timings) throw new Error(data?.error ?? "The ayah times did not load. Try again.");
  return { ...data, timings: data.timings };
}

/** Find which ayahs a recording recites, and when. */
export async function prepareForStudio(
  recording: Recording,
  onStatus: (message: string) => void,
): Promise<StudioRecording> {
  const isPublished = recording.timingsId !== undefined;
  onStatus(isPublished ? "Loading ayahs…" : "Finding ayahs…");
  const { timings, spoken, durationMs } = await requestTimings(recording.id);

  const title = recordingHeading(recording);
  const sourceId = nextSegmentId("src");
  const segments = timingsToSegments(timings, sourceId, { clipId: nextSegmentId("clip") });
  if (segments.length === 0) throw new Error("No ayahs were found in this recording.");
  return {
    surahNumber: segments[0].surah,
    source: {
      id: sourceId,
      kind: "custom",
      name: title,
      url: proxied(recording.audioUrl),
      availableTimings: timings,
      spoken,
      durationMs,
      hasPublishedTimes: isPublished || undefined,
    },
    segments,
    title,
  };
}
