// ─────────────────────────────────────────────────────────────────────────
// POST /api/align — auto-timestamp a custom recitation.
//
// Accepts multipart/form-data:
//   audio:      File   (the recitation, or one entry per piece of it)
//   offsetMs:   number (one per audio piece: where it starts in the recording)
//   segments:   JSON [{surah, fromAyah, toAyah}], the ayahs recited in order,
//               or omitted to detect them from the speech
//   feature:    the paid feature asking, refused when the plan lacks it
//   durationMs: number (client-measured audio duration; used for the mock path)
//
// With OPENROUTER_API_KEY (Cohere Transcribe 2 Nano) or ASSEMBLYAI_API_KEY set →
// transcribe Arabic, then sequence-align the ASR words to the known ayah words
// to derive per-ayah and per-word boundaries.
// Without `segments`, the passage is first detected from the transcript.
// Without a key → MOCK: evenly space the ayahs across `durationMs` (detection
// is impossible, so `segments` is then required).
// ─────────────────────────────────────────────────────────────────────────

import { NextRequest, NextResponse } from "next/server";
import type {
  AlignmentResult,
  AlignmentWord,
  RecitedPassage,
  SpokenWord,
  VerseTiming,
} from "@/lib/types";
import { ayahCount, parseVerseKey, type AyahSegment } from "@/lib/quran/segments";
import { getPassageIndex, getQuranText } from "@/lib/align/quran-text";
import { badRequest, chargeForAudio, readAudioPieces } from "@/lib/align/request";
import { transcribePieces } from "@/lib/align/transcribe";
import { followReciter } from "@/lib/align/spoken-words";
import { deriveVerseBoundaries } from "@/lib/align/sequence-align";
import {
  anchorsIn,
  chunkRun,
  findRecitedRuns,
  rejoinOpenings,
  type RecitedRun,
} from "@/lib/align/detect-passage";
import { requireUser } from "@/lib/auth/require-user";
import { isDbConfigured } from "@/lib/db/client";
import { planAllows, planWith } from "@/lib/plans/plans";
import { tokenizeArabic } from "@/lib/utils";

export const runtime = "nodejs";
// Auto-timestamping (upload + transcription + polling) can take a while.
export const maxDuration = 300;

/**
 * Qur'an words per alignment chunk. Word alignment is quadratic, so an hour of
 * recitation is aligned a few hundred words at a time.
 */
const CHUNK_MAX_WORDS = 400;

/** More passages than any one recording holds; guards against oversized requests. */
const MAX_SEGMENTS = 120;

/** An ayah to align. `number` is its position among the ayahs aligned together. */
interface AyahText {
  number: number;
  verseKey: string;
  arabic: string;
}

async function loadSegment({ surah, fromAyah, toAyah }: AyahSegment): Promise<AyahText[]> {
  const verses = await getQuranText();
  return verses.flatMap(({ verseKey, arabic }) => {
    const ref = parseVerseKey(verseKey);
    return ref.surah === surah && ref.ayah >= fromAyah && ref.ayah <= toAyah
      ? [{ number: ref.ayah, verseKey, arabic }]
      : [];
  });
}

/** Per-ayah and per-word timings for consecutive ayahs, aligned chunk by chunk. */
function alignAyahs(
  ayahs: AyahText[],
  span: { wordStart: number; wordEnd: number; anchors?: RecitedRun["anchors"] },
  asrWords: AlignmentWord[],
  warnings: string[],
  spoken: SpokenWord[],
): VerseTiming[] {
  if (ayahs.length === 0) return [];
  const anchors =
    span.anchors ??
    anchorsIn(
      asrWords.map((w) => w.text),
      ayahs.map((a) => ({ verseKey: `1:${a.number}`, arabic: a.arabic })),
    );
  const run = { ...span, anchors, fromAyah: ayahs[0].number, toAyah: ayahs[ayahs.length - 1].number };
  const wordsPerAyah = new Map(ayahs.map((a) => [a.number, tokenizeArabic(a.arabic).length]));
  return chunkRun(run, wordsPerAyah, CHUNK_MAX_WORDS).flatMap((chunk) => {
    const chunkAyahs = ayahs.filter((a) => a.number >= chunk.fromAyah && a.number <= chunk.toAyah);
    const heard = asrWords.slice(chunk.wordStart, chunk.wordEnd + 1);
    spoken.push(...followReciter(chunkAyahs, heard));
    return deriveVerseBoundaries({ ayahs: chunkAyahs, asrWords: heard, warnings });
  });
}

/** Timings for one detected run of a surah. */
async function alignRun(
  run: RecitedRun,
  asrWords: AlignmentWord[],
  warnings: string[],
  spoken: SpokenWord[],
): Promise<RecitedPassage> {
  const { surah, fromAyah, toAyah } = run;
  return { surah, fromAyah, toAyah, verses: alignAyahs(await loadSegment(run), run, asrWords, warnings, spoken) };
}

/**
 * Timings for ayahs chosen by hand. Ayah numbers repeat across surahs (and when
 * the reciter repeats an ayah), so each ayah is numbered by its position while
 * timed as one sequence, then mapped back to its original segment.
 */
function timeSegments(
  segments: AyahSegment[],
  texts: AyahText[][],
  timeAyahs: (ayahs: AyahText[]) => VerseTiming[],
): RecitedPassage[] {
  const segmentOfPos = new Map<number, number>();
  const flat: AyahText[] = [];
  texts.forEach((group, segIdx) => {
    for (const ayah of group) {
      const pos = flat.length + 1;
      segmentOfPos.set(pos, segIdx);
      flat.push({ ...ayah, number: pos });
    }
  });
  const bySegment: VerseTiming[][] = segments.map(() => []);
  for (const t of timeAyahs(flat)) {
    const segIdx = segmentOfPos.get(t.number) ?? 0;
    bySegment[segIdx].push({ ...t, number: parseVerseKey(t.verseKey).ayah });
  }
  return segments.map((segment, i) => ({
    ...segment,
    verses: bySegment[i],
  }));
}

/** The ayahs chosen by hand, null to detect them, or undefined when malformed. */
function readSegments(field: FormDataEntryValue | null): AyahSegment[] | null | undefined {
  if (field === null || field === "") return null;
  let value: unknown;
  try {
    value = JSON.parse(String(field));
  } catch {
    return undefined;
  }
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_SEGMENTS) return undefined;
  const valid = value.every((s: Partial<AyahSegment> | null) => {
    if (!s || ![s.surah, s.fromAyah, s.toAyah].every(Number.isInteger)) return false;
    const { surah, fromAyah, toAyah } = s as AyahSegment;
    return surah >= 1 && surah <= 114 && fromAyah >= 1 && toAyah >= fromAyah && toAyah <= ayahCount(surah);
  });
  return valid
    ? value.map(({ surah, fromAyah, toAyah }: AyahSegment) => ({ surah, fromAyah, toAyah }))
    : undefined;
}

function averageConfidence(words: AlignmentWord[]): number | null {
  const scored = words.filter((w) => typeof w.confidence === "number");
  if (scored.length === 0) return null;
  return scored.reduce((sum, w) => sum + (w.confidence ?? 0), 0) / scored.length;
}

export async function POST(req: NextRequest) {
  // Without a database there are no accounts to count against, as in local development.
  const user = isDbConfigured() ? await requireUser("Sign in to find the ayahs in a recording.") : null;
  if (user instanceof NextResponse) return user;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return badRequest("Expected multipart/form-data");
  }

  if (user && form.get("feature") === "masjidMode" && !planAllows(user.plan, "masjidMode")) {
    return NextResponse.json({ error: `Masjid mode needs the ${planWith("masjidMode").name} plan.` }, { status: 403 });
  }

  const pieces = readAudioPieces(form);
  const segments = readSegments(form.get("segments"));
  const durationMs = Number(form.get("durationMs"));
  const keys = { openRouter: process.env.OPENROUTER_API_KEY, assemblyAi: process.env.ASSEMBLYAI_API_KEY };
  const canTranscribe = Boolean(keys.openRouter || keys.assemblyAi);

  if (pieces instanceof NextResponse) return pieces;
  if (segments === undefined) return badRequest("Choose a valid ayah range.");
  if (segments === null && !canTranscribe) {
    return badRequest("Detecting the surah needs automatic transcription. Set OPENROUTER_API_KEY on the server, or choose the ayahs yourself.");
  }

  // ── Transcription path. ──
  if (canTranscribe) {
    const refund = await chargeForAudio(user?.id ?? null, pieces.map((piece) => piece.audio));
    if (refund instanceof NextResponse) return refund;
    try {
      const { words: asrWords, provider } = await transcribePieces(pieces, keys);
      const warnings: string[] = [];
      const spoken: SpokenWord[] = [];

      let passages: RecitedPassage[];
      if (segments === null) {
        const runs = findRecitedRuns(asrWords, await getPassageIndex());
        if (runs.length === 0) {
          return NextResponse.json(
            { error: "No surah matches this recitation. Choose the ayahs yourself." },
            { status: 422 },
          );
        }
        const words = rejoinOpenings(asrWords, runs);
        passages = await Promise.all(runs.map((run) => alignRun(run, words, warnings, spoken)));
      } else {
        const texts = await Promise.all(segments.map(loadSegment));
        const whole = { wordStart: 0, wordEnd: asrWords.length - 1 };
        passages = timeSegments(segments, texts, (ayahs) => alignAyahs(ayahs, whole, asrWords, warnings, spoken));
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
        spoken: spoken.sort(([, , a], [, , b]) => a - b),
        raw: asrWords,
        // Chunks can repeat the same notice.
        warnings: warnings.length ? [...new Set(warnings)] : undefined,
      };
      return NextResponse.json(result);
    } catch (err) {
      await refund().catch((refundErr) => console.error("Refunding AI time failed", refundErr));
      const message =
        err instanceof Error ? `Transcription failed (${err.message}). Try again.` : "Transcription failed. Try again.";
      return NextResponse.json({ error: message }, { status: 502 });
    }
  }

  // ── MOCK path (no API key): evenly space ayahs across durationMs. ──
  let texts: AyahText[][];
  try {
    texts = await Promise.all(segments!.map(loadSegment));
  } catch {
    return NextResponse.json({ error: "Loading the surah text failed. Try again." }, { status: 502 });
  }
  const passages = timeSegments(segments!, texts, (ayahs) => {
    const total =
      Number.isFinite(durationMs) && durationMs > 0
        ? durationMs
        : ayahs.length * 5000; // last-resort placeholder: 5s per ayah
    const share = total / ayahs.length;
    return ayahs.map((a, i) => ({
      verseKey: a.verseKey,
      number: a.number,
      startMs: Math.round(i * share),
      endMs: Math.round((i + 1) * share),
    }));
  });
  const [primary] = passages;

  const result: AlignmentResult = {
    verses: primary.verses,
    passage: { surah: primary.surah, fromAyah: primary.fromAyah, toAyah: primary.toAyah },
    passages,
    provider: "mock",
    warnings: [
      "Automatic transcription is not set up on this server, so the ayah timings are evenly spaced estimates. Review and adjust each boundary before you continue.",
    ],
  };
  return NextResponse.json(result);
}
