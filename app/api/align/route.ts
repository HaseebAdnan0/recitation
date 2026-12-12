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
import type { AlignmentResult } from "@/lib/types";
import { alignRecitation, loadSegment, timeSegments, transcriptionKeys, type AyahText } from "@/lib/align/align-recitation";
import { badRequest, chargeForAudio, readAudioPieces } from "@/lib/align/request";
import { requireUser } from "@/lib/auth/require-user";
import { isDbConfigured } from "@/lib/db/client";
import { planAllows, planWith } from "@/lib/plans/plans";
import { ayahCount, type AyahSegment } from "@/lib/quran/segments";

export const runtime = "nodejs";
// Auto-timestamping (upload + transcription + polling) can take a while.
export const maxDuration = 300;

/** More passages than any one recording holds; guards against oversized requests. */
const MAX_SEGMENTS = 120;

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
  const keys = transcriptionKeys();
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
      const result = await alignRecitation(pieces, segments, keys);
      if (!result) {
        return NextResponse.json(
          { error: "No surah matches this recitation. Choose the ayahs yourself." },
          { status: 422 },
        );
      }
      if (result.verses.length === 0) return badRequest("The chosen range has no ayahs. Choose another range.");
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
