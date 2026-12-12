import { NextRequest, NextResponse } from "next/server";
import { badRequest, chargeForSeconds } from "@/lib/align/request";
import { requireUser } from "@/lib/auth/require-user";
import { coverRecording, wasRecited } from "@/lib/clips/cover-recording";
import { isDbConfigured } from "@/lib/db/client";
import { findRecording } from "@/lib/recordings/catalog";
import { fetchRecording, findTimings, publishedTimings, RecordingTooLongError } from "@/lib/recordings/find-timings";
import { latestPrayers } from "@/lib/recordings/haramain/today";
import { savedTimings, type FoundTimings } from "@/lib/recordings/saved-timings";
import { studioLimit } from "@/lib/recordings/studio-limit";
import type { Recording, RecordingTimings } from "@/lib/recordings/types";
import type { VerseTiming } from "@/lib/types";

export const runtime = "nodejs";
// Downloading and transcribing a long recording can take a while.
export const maxDuration = 300;

const FAILED_MESSAGE = "The ayah times did not load. Try again.";
const NO_AYAHS_MESSAGE = "No ayahs were found in this recording.";

/** A prayer posted since the library's list was last made. */
async function newPrayer(id: unknown): Promise<Recording | undefined> {
  return (await latestPrayers()).find(({ recording }) => recording.id === id)?.recording;
}

/** The published times, or none when there are none or they don't load: the ayahs can still be heard. */
async function loadPublished(recording: Recording): Promise<VerseTiming[]> {
  if (recording.timingsId === undefined) return [];
  return publishedTimings(recording).catch((err) => {
    console.error("Loading published ayah times failed", err);
    return [];
  });
}

async function openPublished(timings: VerseTiming[], userId: number | null) {
  const refund = await chargeForSeconds(userId, timings.at(-1)!.endMs / 1000);
  if (refund instanceof NextResponse) return refund;
  return NextResponse.json({ timings } satisfies RecordingTimings);
}

function foundResponse({ durationMs, result }: FoundTimings, published: VerseTiming[]) {
  const heard = (result?.passages?.flatMap((passage) => passage.verses) ?? result?.verses ?? []).filter(wasRecited);
  const heardKeys = new Set(heard.map(({ verseKey }) => verseKey));
  const missed = published.filter(({ verseKey }) => !heardKeys.has(verseKey));
  const timings = coverRecording([...heard, ...missed], result?.raw ?? [], durationMs);
  if (timings.length === 0) return NextResponse.json({ error: NO_AYAHS_MESSAGE }, { status: 422 });
  return NextResponse.json({ timings, spoken: result?.spoken, durationMs } satisfies RecordingTimings);
}

async function openTranscribed(recording: Recording, published: VerseTiming[], userId: number | null) {
  const hasAyahs = ({ result }: FoundTimings) => result !== null || published.length > 0;
  const saved = await savedTimings(recording.id);
  if (saved && !hasAyahs(saved)) return foundResponse(saved, published);

  const audio = saved ? null : await fetchRecording(recording);
  const refund = await chargeForSeconds(userId, (saved ?? audio!).durationMs / 1000);
  if (refund instanceof NextResponse) return refund;
  if (saved) return foundResponse(saved, published);
  try {
    const found = await findTimings(recording, audio!);
    if (!hasAyahs(found)) await refund();
    return foundResponse(found, published);
  } catch (err) {
    await refund().catch((refundErr) => console.error("Refunding AI time failed", refundErr));
    throw err;
  }
}

/** Published times have no words, so they are only used alone when the recording can't be transcribed. */
async function openRecording(recording: Recording, userId: number | null) {
  const published = await loadPublished(recording);
  try {
    return await openTranscribed(recording, published, userId);
  } catch (err) {
    if (published.length === 0) throw err;
    if (!(err instanceof RecordingTooLongError)) console.error("Transcribing a recording failed", err);
    return openPublished(published, userId);
  }
}

/**
 * POST /api/recordings/timings {id}: when each ayah starts in a library recording.
 * Its length counts towards the user's minutes every time, even when the
 * times were found before.
 */
export async function POST(req: NextRequest) {
  // Without a database there are no accounts to count against, as in local development.
  const user = isDbConfigured() ? await requireUser("Sign in to open a recording in the Studio.") : null;
  if (user instanceof NextResponse) return user;

  const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const recording = findRecording(body?.id) ?? (await newPrayer(body?.id));
  if (!recording) return NextResponse.json({ error: "This recording was not found." }, { status: 404 });
  const limit = studioLimit(recording);
  if (limit) return badRequest(limit);

  try {
    return await openRecording(recording, user?.id ?? null);
  } catch (err) {
    if (err instanceof RecordingTooLongError) return badRequest("This recording is too long for the Studio.");
    console.error("Loading ayah times failed", err);
    return NextResponse.json({ error: FAILED_MESSAGE }, { status: 502 });
  }
}
