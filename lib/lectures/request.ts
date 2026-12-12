"use client";

import { extractSpeechPieces } from "@/lib/clips/media";
import type { LectureResult } from "@/lib/lectures/types";

/** Send an Arabic talk's audio to be captioned, and translated when a translation is chosen. */
export async function captionLecture(
  file: File,
  { translationId, onExtracted }: { translationId: number | null; onExtracted: (fraction: number) => void },
): Promise<LectureResult> {
  const body = new FormData();
  for (const piece of await extractSpeechPieces(file, onExtracted)) {
    body.append("audio", piece.audio);
    body.append("offsetMs", String(piece.offsetMs));
  }
  onExtracted(1);
  if (translationId !== null) body.set("translationId", String(translationId));
  const res = await fetch("/api/lectures", { method: "POST", body });
  const data = (await res.json().catch(() => null)) as (LectureResult & { error?: string }) | null;
  if (!res.ok || !data) throw new Error(data?.error ?? `Captioning failed (error ${res.status}). Try again.`);
  return data;
}
