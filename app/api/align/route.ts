// ─────────────────────────────────────────────────────────────────────────
// POST /api/align — auto-timestamp a custom recitation.
//
// Accepts multipart/form-data:
//   audio:      File   (the uploaded recitation)
//   surah:      number (1‑114), or omitted to detect it from the speech
//   from:       number (first ayah; required with `surah`)
//   to:         number (last ayah; required with `surah`)
//   durationMs: number (client-measured audio duration; used for the mock path)
//
// With ASSEMBLYAI_API_KEY set → transcribe Arabic, then sequence-align the ASR
// words to the known ayah words to derive per-ayah and per-word boundaries.
// Without `surah`, the passage is first detected from the transcript.
// Without a key → MOCK: evenly space the ayahs across `durationMs` (detection
// is impossible, so `surah` is then required).
// ─────────────────────────────────────────────────────────────────────────

import { NextRequest, NextResponse } from "next/server";
import type { AlignmentResult, AlignmentWord, VerseTiming } from "@/lib/types";
import { getAllVerses, getChapterVerses } from "@/lib/quran/api";
import { transcribeArabic } from "@/lib/align/assemblyai";
import { deriveVerseBoundaries } from "@/lib/align/sequence-align";
import {
  buildPassageIndex,
  detectPassage,
  type PassageIndex,
} from "@/lib/align/detect-passage";

export const runtime = "nodejs";
// Auto-timestamping (upload + transcription + polling) can take a while.
export const maxDuration = 300;

/** Detection below this share of matched phrases is reported as uncertain. */
const LOW_DETECTION_CONFIDENCE = 0.25;

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

let passageIndex: Promise<PassageIndex> | null = null;

/** The whole-Qur'an phrase index, built once per server process. */
function getPassageIndex(): Promise<PassageIndex> {
  passageIndex ??= getAllVerses()
    .then(buildPassageIndex)
    .catch((err) => {
      passageIndex = null;
      throw err;
    });
  return passageIndex;
}

async function loadAyahs(surah: number, from: number, to: number) {
  const verses = await getChapterVerses(surah, {});
  return verses
    .filter((v) => v.number >= from && v.number <= to)
    .map((v) => ({ number: v.number, verseKey: v.verseKey, arabic: v.arabic }));
}

function averageConfidence(words: AlignmentWord[]): number | null {
  const scored = words.filter((w) => typeof w.confidence === "number");
  if (scored.length === 0) return null;
  return scored.reduce((sum, w) => sum + (w.confidence ?? 0), 0) / scored.length;
}

export async function POST(req: NextRequest) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return badRequest("Expected multipart/form-data");
  }

  const audio = form.get("audio");
  const surahField = form.get("surah");
  const detect = surahField === null || surahField === "";
  const surah = Number(surahField);
  const from = Number(form.get("from"));
  const to = Number(form.get("to"));
  const durationMs = Number(form.get("durationMs"));
  const apiKey = process.env.ASSEMBLYAI_API_KEY;

  if (!(audio instanceof File)) return badRequest("Missing audio file");
  if (detect && !apiKey) {
    return badRequest("Detecting the surah needs automatic transcription (ASSEMBLYAI_API_KEY).");
  }
  if (!detect) {
    if (!Number.isFinite(surah) || surah < 1 || surah > 114) {
      return badRequest("Invalid surah");
    }
    if (!Number.isFinite(from) || !Number.isFinite(to) || from < 1 || to < from) {
      return badRequest("Invalid ayah range");
    }
  }

  // ── AssemblyAI path. ──
  if (apiKey) {
    try {
      const asrWords = await transcribeArabic(await audio.arrayBuffer(), apiKey);
      const warnings: string[] = [];

      let passage = { surah, fromAyah: from, toAyah: to };
      if (detect) {
        const found = detectPassage(asrWords.map((w) => w.text), await getPassageIndex());
        if (!found) {
          return NextResponse.json(
            { error: "Could not recognise the recitation. Choose the surah and ayahs manually." },
            { status: 422 },
          );
        }
        if (found.confidence < LOW_DETECTION_CONFIDENCE) {
          warnings.push("The detected surah is uncertain. Check it before making clips.");
        }
        passage = { surah: found.surah, fromAyah: found.fromAyah, toAyah: found.toAyah };
      }

      const ayahs = await loadAyahs(passage.surah, passage.fromAyah, passage.toAyah);
      if (ayahs.length === 0) return badRequest("No ayahs in requested range");

      // `warnings` is passed in so deriveVerseBoundaries can flag the case where
      // no ASR word matched any gold word (timings estimated by even spacing).
      const verses = deriveVerseBoundaries({ ayahs, asrWords, warnings });

      const confidence = averageConfidence(asrWords);
      if (confidence !== null && confidence < 0.5) {
        warnings.push(
          "Low transcription confidence — please review and adjust the detected timings before continuing.",
        );
      }
      if (asrWords.length === 0) {
        warnings.push(
          "No speech was detected in the audio. Timings are estimated — please review them.",
        );
      }

      const result: AlignmentResult = {
        verses,
        passage,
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

  let ayahs;
  try {
    ayahs = await loadAyahs(surah, from, to);
  } catch {
    return NextResponse.json({ error: "Failed to load surah text" }, { status: 502 });
  }
  if (ayahs.length === 0) return badRequest("No ayahs in requested range");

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
    passage: { surah, fromAyah: from, toAyah: to },
    provider: "mock",
    warnings: [
      "Automatic transcription is not configured, so verse timings are evenly estimated. Please review and adjust each boundary before continuing.",
    ],
  };
  return NextResponse.json(result);
}
