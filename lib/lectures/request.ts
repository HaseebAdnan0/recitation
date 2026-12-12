"use client";

import { extractSpeechPieces } from "@/lib/clips/media";
import type { LectureResult } from "@/lib/lectures/types";

/** Send a talk's audio to be captioned, and translated when asked. */
export async function captionLecture(
  file: File,
  { translate, onExtracted }: { translate: boolean; onExtracted: (fraction: number) => void },
): Promise<LectureResult> {
  const body = new FormData();
  for (const piece of await extractSpeechPieces(file, onExtracted)) {
    body.append("audio", piece.audio);
    body.append("offsetMs", String(piece.offsetMs));
  }
  onExtracted(1);
  body.set("translate", String(translate));
  const res = await fetch("/api/lectures", { method: "POST", body });
  const data = (await res.json().catch(() => null)) as (LectureResult & { error?: string }) | null;
  if (!res.ok || !data) throw new Error(data?.error ?? `Captioning failed (error ${res.status}). Try again.`);
  return data;
}
