// ─────────────────────────────────────────────────────────────────────────
// POST /api/align — auto-timestamp a custom recitation.
//
// Accepts multipart/form-data:
//   audio:      File   (the uploaded recitation)
//   surah:      number (1‑114)
//   from:       number (first ayah)
//   to:         number (last ayah)
//   durationMs: number (client-measured audio duration; used for the mock path)
//
// With ASSEMBLYAI_API_KEY set → transcribe Arabic, then sequence-align the ASR
// words to the known ayah words to derive per-ayah boundaries.
// Without a key → MOCK: evenly space the ayahs across `durationMs`.
// ─────────────────────────────────────────────────────────────────────────

import { NextRequest, NextResponse } from "next/server";
import type { AlignmentResult, VerseTiming } from "@/lib/types";
import { getChapterVerses } from "@/lib/quran/api";
import { transcribeArabic } from "@/lib/align/assemblyai";
import { deriveVerseBoundaries } from "@/lib/align/sequence-align";

export const runtime = "nodejs";
// Auto-timestamping (upload + transcription + polling) can take a while.
export const maxDuration = 300;

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

export async function POST(req: NextRequest) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return badRequest("Expected multipart/form-data");
  }

  const audio = form.get("audio");
  const surah = Number(form.get("surah"));
  const from = Number(form.get("from"));
  const to = Number(form.get("to"));
  const durationMs = Number(form.get("durationMs"));

  if (!(audio instanceof File)) return badRequest("Missing audio file");
  if (!Number.isFinite(surah) || surah < 1 || surah > 114) {
    return badRequest("Invalid surah");
  }
  if (!Number.isFinite(from) || !Number.isFinite(to) || from < 1 || to < from) {
    return badRequest("Invalid ayah range");
  }

  // ── Known ayah text (server-side), sliced to the requested range. ──
  let allVerses;
  try {
    allVerses = await getChapterVerses(surah, {});
  } catch {
    return NextResponse.json(
      { error: "Failed to load surah text" },
      { status: 502 },
    );
  }
  const ayahs = allVerses
    .filter((v) => v.number >= from && v.number <= to)
    .map((v) => ({ number: v.number, verseKey: v.verseKey, arabic: v.arabic }));

  if (ayahs.length === 0) return badRequest("No ayahs in requested range");

  const apiKey = process.env.ASSEMBLYAI_API_KEY;

  // ── AssemblyAI path. ──
  if (apiKey) {
    try {
      const buffer = await audio.arrayBuffer();
      const asrWords = await transcribeArabic(buffer, apiKey);
      // `warnings` is passed in so deriveVerseBoundaries can flag the case where
      // no ASR word matched any gold word (timings estimated by even spacing).
      const warnings: string[] = [];
      const verses = deriveVerseBoundaries({ ayahs, asrWords, warnings });

      const scored = asrWords.filter((w) => typeof w.confidence === "number");
      if (scored.length > 0) {
        const avg =
          scored.reduce((sum, w) => sum + (w.confidence ?? 0), 0) /
          scored.length;
        if (avg < 0.5) {
          warnings.push(
            "Low transcription confidence — please review and adjust the detected timings before continuing.",
          );
        }
      }
      if (asrWords.length === 0) {
        warnings.push(
          "No speech was detected in the audio. Timings are estimated — please review them.",
        );
      }

      const result: AlignmentResult = {
        verses,
        provider: "assemblyai",
        raw: asrWords,
        warnings: warnings.length ? warnings : undefined,
      };
      return NextResponse.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Auto-timestamping failed";
      return NextResponse.json({ error: message }, { status: 502 });
    }
  }

  // ── MOCK path (no API key): evenly space ayahs across durationMs. ──
  const total =
    Number.isFinite(durationMs) && durationMs > 0
      ? durationMs
      : ayahs.length * 5000; // last-resort placeholder: 5s per ayah
  const share = total / ayahs.length;
  const verses: VerseTiming[] = ayahs.map((a, i) => ({
    verseKey: a.verseKey,
    number: a.number,
    startMs: Math.round(i * share),
    endMs: Math.round((i + 1) * share),
  }));

  const result: AlignmentResult = {
    verses,
    provider: "mock",
    warnings: [
      "Automatic transcription is not configured, so verse timings are evenly estimated. Please review and adjust each boundary before continuing.",
    ],
  };
  return NextResponse.json(result);
}
