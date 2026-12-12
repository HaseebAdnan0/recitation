import { NextRequest, NextResponse } from "next/server";
import { badRequest, chargeForSeconds } from "@/lib/align/request";
import { requireUser } from "@/lib/auth/require-user";
import { coverRecording } from "@/lib/clips/cover-recording";
import { isDbConfigured } from "@/lib/db/client";
import { findRecording } from "@/lib/recordings/catalog";
import { fetchRecording, findTimings, publishedTimings, RecordingTooLongError } from "@/lib/recordings/find-timings";
import { latestPrayers } from "@/lib/recordings/haramain/today";
import { savedTimings, type FoundTimings } from "@/lib/recordings/saved-timings";
import { studioLimit } from "@/lib/recordings/studio-limit";
import type { Recording, RecordingTimings } from "@/lib/recordings/types";

export const runtime = "nodejs";
// Downloading and transcribing a long recording can take a while.
export const maxDuration = 300;

const FAILED_MESSAGE = "The ayah times did not load. Try again.";
const NO_AYAHS_MESSAGE = "No ayahs were found in this recording.";

/** A prayer posted since the library's list was last made. */
async function newPrayer(id: unknown): Promise<Recording | undefined> {
  return (await latestPrayers()).find(({ recording }) => recording.id === id)?.recording;
}

async function openPublished(recording: Recording, userId: number | null) {
  const timings = await publishedTimings(recording);
  const durationMs = timings.at(-1)?.endMs;
  if (!durationMs) return NextResponse.json({ error: NO_AYAHS_MESSAGE }, { status: 422 });
  const refund = await chargeForSeconds(userId, durationMs / 1000);
  if (refund instanceof NextResponse) return refund;
  return NextResponse.json({ timings } satisfies RecordingTimings);
}

function foundResponse({ durationMs, result }: FoundTimings) {
  if (!result) return NextResponse.json({ error: NO_AYAHS_MESSAGE }, { status: 422 });
  const verses = result.passages?.flatMap((passage) => passage.verses) ?? result.verses;
  const timings = coverRecording(verses, result.raw ?? [], durationMs);
  return NextResponse.json({ timings, spoken: result.spoken, durationMs } satisfies RecordingTimings);
}

async function openTranscribed(recording: Recording, userId: number | null) {
  const saved = await savedTimings(recording.id);
  if (saved && !saved.result) return foundResponse(saved);

  const audio = saved ? null : await fetchRecording(recording);
  const refund = await chargeForSeconds(userId, (saved ?? audio!).durationMs / 1000);
  if (refund instanceof NextResponse) return refund;
  if (saved) return foundResponse(saved);
  try {
    const found = await findTimings(recording, audio!);
    if (!found.result) await refund();
    return foundResponse(found);
  } catch (err) {
    await refund().catch((refundErr) => console.error("Refunding AI time failed", refundErr));
    throw err;
  }
}

/**
 * POST /api/recordings/timings {id}: when each ayah starts in a library recording.
 * Its length counts towards the user's minutes every time, even when the times
 * are published or were found before.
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
    const open = recording.timingsId ? openPublished : openTranscribed;
    return await open(recording, user?.id ?? null);
  } catch (err) {
    if (err instanceof RecordingTooLongError) return badRequest("This recording is too long for the Studio.");
    console.error("Loading ayah times failed", err);
    return NextResponse.json({ error: FAILED_MESSAGE }, { status: 502 });
  }
}
