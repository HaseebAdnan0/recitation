"use client";

import type { AlignmentResult, RecitedPassage, SpokenWord } from "@/lib/types";
import type { FeatureTrack } from "@/lib/clips/features";
import { analyseRecitation, extractSpeechPieces, type SpeechPiece } from "@/lib/clips/media";
import type { PlanFeature } from "@/lib/plans/plans";
import type { AyahSegment } from "@/lib/quran/segments";

export interface Analysis {
  /** Every passage recited, in recording order. */
  passages: RecitedPassage[];
  spoken?: SpokenWord[];
  track: FeatureTrack;
  warnings: string[];
  /** Why no clips can be cut, when word timings are missing. */
  unavailable?: string;
}

interface AlignmentOptions {
  /** The ayahs recited, when chosen by hand. */
  manual?: AyahSegment | null;
  /** The paid feature asking, which the server checks the plan for. */
  feature?: PlanFeature;
}

async function requestAlignment(pieces: SpeechPiece[], { manual, feature }: AlignmentOptions): Promise<AlignmentResult> {
  const body = new FormData();
  for (const piece of pieces) {
    body.append("audio", piece.audio);
    body.append("offsetMs", String(piece.offsetMs));
  }
  if (manual) body.set("segments", JSON.stringify([manual]));
  if (feature) body.set("feature", feature);
  const res = await fetch("/api/align", { method: "POST", body });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? `Transcription failed (error ${res.status}). Try again.`);
  }
  return (await res.json()) as AlignmentResult;
}

/** Match an uploaded recording to its ayahs, and listen to it. */
export async function analyseUpload(
  upload: File,
  { onProgress, ...options }: AlignmentOptions & { onProgress: (step: "extract" | "analyse", fraction: number) => void },
): Promise<Analysis> {
  const alignment = extractSpeechPieces(upload, (p) => onProgress("extract", p)).then((pieces) => {
    onProgress("extract", 1);
    return requestAlignment(pieces, options);
  });
  const features = analyseRecitation(upload, (p) => onProgress("analyse", p));
  const [aligned, { track }] = await Promise.all([alignment, features]);
  const passages =
    aligned.passages ?? (aligned.passage ? [{ ...aligned.passage, verses: aligned.verses }] : []);
  if (passages.length === 0) throw new Error("No surah matches this recitation. Choose the surah and ayahs yourself, then try again.");
  return {
    passages,
    spoken: aligned.spoken,
    track,
    warnings: aligned.warnings ?? [],
    unavailable:
      aligned.provider === "mock"
        ? "Finding clips needs word timings from automatic transcription. Set ASSEMBLYAI_API_KEY on the server and try again."
        : undefined,
  };
}
