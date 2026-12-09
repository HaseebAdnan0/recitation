// ─────────────────────────────────────────────────────────────────────────
// POST /api/align — auto-timestamp a custom recitation.
//
// Accepts multipart/form-data:
//   audio:      File   (the recitation, or one entry per piece of it)
//   offsetMs:   number (one per audio piece: where it starts in the recording)
//   surah:      number (1‑114), or omitted to detect it from the speech
//   from:       number (first ayah; required with `surah`)
//   to:         number (last ayah; required with `surah`)
//   durationMs: number (client-measured audio duration; used for the mock path)
//
// With OPENROUTER_API_KEY (Cohere Transcribe 2 Nano) or ASSEMBLYAI_API_KEY set →
// transcribe Arabic, then sequence-align the ASR words to the known ayah words
// to derive per-ayah and per-word boundaries.
// Without `surah`, the passage is first detected from the transcript.
// Without a key → MOCK: evenly space the ayahs across `durationMs` (detection
// is impossible, so `surah` is then required).
// ─────────────────────────────────────────────────────────────────────────

import { NextRequest, NextResponse } from "next/server";
import type {
  AlignmentResult,
  AlignmentWord,
  RecitedPassage,
  VerseTiming,
} from "@/lib/types";
import { getAllVerses, getChapterVerses } from "@/lib/quran/api";
import { transcribePieces, type AudioPiece } from "@/lib/align/transcribe";
import { deriveVerseBoundaries } from "@/lib/align/sequence-align";
import {
  anchorsIn,
  buildPassageIndex,
  chunkRun,
  findRecitedRuns,
  rejoinOpenings,
  type PassageIndex,
  type RecitedRun,
} from "@/lib/align/detect-passage";
import { tokenizeArabic } from "@/lib/utils";

export const runtime = "nodejs";
// Auto-timestamping (upload + transcription + polling) can take a while.
export const maxDuration = 300;

/**
 * Qur'an words per alignment chunk. Word alignment is quadratic, so an hour of
 * recitation is aligned a few hundred words at a time.
 */
const CHUNK_MAX_WORDS = 400;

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

/** Per-ayah and per-word timings for one run, aligned chunk by chunk. */
async function alignRun(
  run: Omit<RecitedRun, "anchors" | "openingWord"> & { anchors?: RecitedRun["anchors"] },
  asrWords: AlignmentWord[],
  warnings: string[],
): Promise<RecitedPassage> {
  const ayahs = await loadAyahs(run.surah, run.fromAyah, run.toAyah);
  const anchors =
    run.anchors ??
    anchorsIn(
      asrWords.map((w) => w.text),
      ayahs.map((a) => ({ verseKey: a.verseKey, arabic: a.arabic })),
    );
  const wordsPerAyah = new Map(ayahs.map((a) => [a.number, tokenizeArabic(a.arabic).length]));
  const chunks = chunkRun({ ...run, anchors }, wordsPerAyah, CHUNK_MAX_WORDS);
  const verses = chunks.flatMap((chunk) =>
    deriveVerseBoundaries({
      ayahs: ayahs.filter((a) => a.number >= chunk.fromAyah && a.number <= chunk.toAyah),
      asrWords: asrWords.slice(chunk.wordStart, chunk.wordEnd + 1),
      warnings,
    }),
  );
  return { surah: run.surah, fromAyah: run.fromAyah, toAyah: run.toAyah, verses };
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

  const audio = form.getAll("audio");
  const offsets = form.getAll("offsetMs").map(Number);
  const surahField = form.get("surah");
  const detect = surahField === null || surahField === "";
  const surah = Number(surahField);
  const from = Number(form.get("from"));
  const to = Number(form.get("to"));
  const durationMs = Number(form.get("durationMs"));
  const keys = { openRouter: process.env.OPENROUTER_API_KEY, assemblyAi: process.env.ASSEMBLYAI_API_KEY };
  const canTranscribe = Boolean(keys.openRouter || keys.assemblyAi);

  if (audio.length === 0 || !audio.every((piece) => piece instanceof File)) return badRequest("Add an audio file.");
  if (audio.length > 1 && (offsets.length !== audio.length || !offsets.every((o) => Number.isFinite(o) && o >= 0))) {
    return badRequest("Each audio piece needs its start time.");
  }
  const pieces: AudioPiece[] = audio.map((piece, i) => ({ audio: piece as File, offsetMs: offsets[i] ?? 0 }));
  if (detect && !canTranscribe) {
    return badRequest("Detecting the surah needs automatic transcription. Set OPENROUTER_API_KEY on the server, or choose the surah yourself.");
  }
  if (!detect) {
    if (!Number.isFinite(surah) || surah < 1 || surah > 114) {
      return badRequest("Choose a surah from 1 to 114.");
    }
    if (!Number.isFinite(from) || !Number.isFinite(to) || from < 1 || to < from) {
      return badRequest("Choose a valid ayah range.");
    }
  }

  // ── Transcription path. ──
  if (canTranscribe) {
    try {
      const { words: asrWords, provider } = await transcribePieces(pieces, keys);
      const warnings: string[] = [];

      let passages: RecitedPassage[];
      if (detect) {
        const runs = findRecitedRuns(asrWords, await getPassageIndex());
        if (runs.length === 0) {
          return NextResponse.json(
            { error: "No surah matches this recitation. Choose the surah and ayahs yourself." },
            { status: 422 },
          );
        }
        const words = rejoinOpenings(asrWords, runs);
        passages = await Promise.all(runs.map((run) => alignRun(run, words, warnings)));
      } else {
        const whole = { surah, fromAyah: from, toAyah: to, wordStart: 0, wordEnd: asrWords.length - 1 };
        passages = [await alignRun(whole, asrWords, warnings)];
      }
      const [primary] = passages;
      if (primary.verses.length === 0) return badRequest("The chosen range has no ayahs. Choose another range.");

      const confidence = averageConfidence(asrWords);
      if (confidence !== null && confidence < 0.5) {
        warnings.push(
          "Low transcription confidence. Review and adjust the detected timings before you continue.",
        );
      }
      if (asrWords.length === 0) {
        warnings.push(
          "No speech found in the audio. The timings are estimates, so review each one.",
        );
      }

      const result: AlignmentResult = {
        verses: primary.verses,
        passage: { surah: primary.surah, fromAyah: primary.fromAyah, toAyah: primary.toAyah },
        passages,
        provider,
        raw: asrWords,
        // Chunks can repeat the same notice.
        warnings: warnings.length ? [...new Set(warnings)] : undefined,
      };
      return NextResponse.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? `Transcription failed (${err.message}). Try again.` : "Transcription failed. Try again.";
      return NextResponse.json({ error: message }, { status: 502 });
    }
  }

  let ayahs;
  try {
    ayahs = await loadAyahs(surah, from, to);
  } catch {
    return NextResponse.json({ error: "Loading the surah text failed. Try again." }, { status: 502 });
  }
  if (ayahs.length === 0) return badRequest("The chosen range has no ayahs. Choose another range.");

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
      "Automatic transcription is not set up on this server, so the ayah timings are evenly spaced estimates. Review and adjust each boundary before you continue.",
    ],
  };
  return NextResponse.json(result);
}
