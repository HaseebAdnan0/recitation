"use client";

import type { AlignmentResult, SpokenWord, VerseTiming } from "@/lib/types";
import { coverRecording } from "@/lib/clips/cover-recording";
import { durationMsOf, extractSpeechPieces } from "@/lib/clips/media";

export interface DetectedAyahs {
  /** Back to back over the whole recording; empty when none were found. */
  timings: VerseTiming[];
  /** Every Quran word heard, in order. */
  spoken?: SpokenWord[];
  durationMs: number;
}

/** Find which ayahs a recording recites, and when each one starts. */
export async function detectAyahs(file: File): Promise<DetectedAyahs> {
  const durationMs = await durationMsOf(file);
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
  const verses = aligned.passages?.flatMap((p) => p.verses) ?? aligned.verses;
  return { timings: coverRecording(verses, aligned.raw ?? [], durationMs), spoken: aligned.spoken, durationMs };
}
