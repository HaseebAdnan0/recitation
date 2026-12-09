"use client";

import type { AlignmentResult, ArchiveRecitationRef, VerseTiming } from "@/lib/types";
import { getSurah } from "@/lib/quran/api";
import { proxied } from "@/lib/proxy-hosts";
import { downloadRecitation, extractSpeechPieces } from "@/lib/clips/media";

export interface LoadedArchiveSurah {
  itemId: string;
  audioUrl: string;
  creditUrl: string;
  creditLabel: string;
  timings: VerseTiming[];
}

/**
 * Resolve an archive.org Haramain Taraweeh surah MP3 and its ayah timings.
 * If timings are not cached yet, extracts compact speech pieces in the browser,
 * aligns them with `/api/align`, and caches the timings on the server (storing
 * no copies of the audio).
 */
export async function loadArchiveSurah(
  ref: ArchiveRecitationRef,
  surahNumber: number,
  onStatus?: (message: string) => void,
): Promise<LoadedArchiveSurah> {
  const surah = getSurah(surahNumber);
  if (!surah) throw new Error("Unknown surah.");

  onStatus?.("Finding recording on Internet Archive…");
  const params = new URLSearchParams({
    mosque: ref.mosque,
    year: String(ref.year),
    surah: String(surahNumber),
  });
  const res = await fetch(`/api/archive/surah?${params.toString()}`, { cache: "no-store" });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? "This surah is not available for the selected year.");
  }
  const meta = (await res.json()) as {
    itemId: string;
    audioUrl: string;
    creditUrl: string;
    creditLabel: string;
    timings: VerseTiming[] | null;
  };

  if (meta.timings && meta.timings.length > 0) {
    return {
      itemId: meta.itemId,
      audioUrl: meta.audioUrl,
      creditUrl: meta.creditUrl,
      creditLabel: meta.creditLabel,
      timings: meta.timings,
    };
  }

  onStatus?.("Downloading audio to sync ayahs…");
  const file = await downloadRecitation(proxied(meta.audioUrl), `${surah.nameSimple}.mp3`);

  onStatus?.("Preparing audio for ayah timing…");
  const pieces = await extractSpeechPieces(file);

  onStatus?.("Detecting ayah timings…");
  const body = new FormData();
  for (const piece of pieces) {
    body.append("audio", piece.audio);
    body.append("offsetMs", String(piece.offsetMs));
  }
  body.set(
    "segments",
    JSON.stringify([{ surah: surahNumber, fromAyah: 1, toAyah: surah.versesCount }]),
  );

  const alignRes = await fetch("/api/align", { method: "POST", body });
  if (!alignRes.ok) {
    const data = (await alignRes.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? "Syncing ayah timings failed. Try again.");
  }
  const aligned = (await alignRes.json()) as AlignmentResult;
  const timings = aligned.passages?.flatMap((p) => p.verses) ?? aligned.verses;
  if (timings.length === 0) throw new Error("No ayah timings were returned for this recording.");

  // Cache timings (metadata only — never audio) so the next load is instant.
  if (aligned.provider !== "mock") {
    void fetch("/api/archive/surah", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mosque: ref.mosque,
        year: ref.year,
        surah: surahNumber,
        itemId: meta.itemId,
        timings,
      }),
    }).catch(() => {});
  }

  return {
    itemId: meta.itemId,
    audioUrl: meta.audioUrl,
    creditUrl: meta.creditUrl,
    creditLabel: meta.creditLabel,
    timings,
  };
}
