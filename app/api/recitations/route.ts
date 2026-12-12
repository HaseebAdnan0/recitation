import { NextRequest, NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db/client";
import { isR2Configured, objectSize, publicUrl } from "@/lib/storage/r2";
import { getSessionUser } from "@/lib/auth/server";
import { insertRecitation, listRecitations } from "@/lib/community/server";
import { PUBLISH_LIMITS } from "@/lib/community/types";
import type { CommunitySort } from "@/lib/community/types";
import type { VerseTiming } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — public recitation feed (search, filter by reciter/surah, sort top|new). */
export async function GET(req: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ results: [], page: 1, hasMore: false, disabled: true });
  }

  const user = await getSessionUser();
  const sp = req.nextUrl.searchParams;
  const reciter = sp.get("reciter")?.trim() || undefined;
  const search = sp.get("search")?.trim() || undefined;
  const surahRaw = Number(sp.get("surah"));
  const surah = Number.isInteger(surahRaw) && surahRaw >= 1 && surahRaw <= 114 ? surahRaw : undefined;
  const sort: CommunitySort = sp.get("sort") === "new" ? "new" : "top";
  const pageRaw = Number(sp.get("page"));
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;

  const { results, hasMore } = await listRecitations({
    reciter,
    search,
    surah,
    sort,
    page,
    viewerId: user?.id,
  });

  return NextResponse.json({ results, page, hasMore });
}

interface FinalizeBody {
  uploadId?: unknown;
  key?: unknown;
  title?: unknown;
  surahNumber?: unknown;
  ayahStart?: unknown;
  ayahEnd?: unknown;
  reciterName?: unknown;
  isAnonymous?: unknown;
  durationMs?: unknown;
  timings?: unknown;
}

function isValidTimings(value: unknown): value is VerseTiming[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (t) =>
        t &&
        typeof t === "object" &&
        typeof (t as VerseTiming).number === "number" &&
        typeof (t as VerseTiming).startMs === "number" &&
        typeof (t as VerseTiming).endMs === "number",
    )
  );
}

/** POST — finalize a publish: verify the uploaded object, then store metadata. */
export async function POST(req: NextRequest) {
  if (!isDbConfigured() || !isR2Configured()) {
    return NextResponse.json(
      { error: "Community publishing is not configured on this server." },
      { status: 503 },
    );
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to publish." }, { status: 401 });
  }

  let body: FinalizeBody;
  try {
    body = (await req.json()) as FinalizeBody;
  } catch {
    return NextResponse.json({ error: "Invalid request. Reload the page and try again." }, { status: 400 });
  }

  const uploadId = String(body.uploadId ?? "");
  const key = String(body.key ?? "");
  const title = String(body.title ?? "").trim();
  const surahNumber = Number(body.surahNumber);
  const ayahStart = Number(body.ayahStart);
  const ayahEnd = Number(body.ayahEnd);
  const reciterName = body.reciterName
    ? String(body.reciterName).trim().slice(0, PUBLISH_LIMITS.reciterNameMax)
    : null;
  const isAnonymous = Boolean(body.isAnonymous);
  const durationMs =
    body.durationMs != null && Number.isFinite(Number(body.durationMs))
      ? Math.max(0, Math.round(Number(body.durationMs)))
      : null;
  const timings = body.timings;

  // Validate the request shape.
  if (!title || title.length > PUBLISH_LIMITS.titleMax) {
    return NextResponse.json({ error: "Enter a title of 1 to 160 characters." }, { status: 400 });
  }
  if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114) {
    return NextResponse.json({ error: "Choose a surah from 1 to 114." }, { status: 400 });
  }
  if (
    !Number.isInteger(ayahStart) ||
    !Number.isInteger(ayahEnd) ||
    ayahStart < 1 ||
    ayahEnd < ayahStart
  ) {
    return NextResponse.json({ error: "Choose a valid ayah range." }, { status: 400 });
  }
  if (!isValidTimings(timings)) {
    return NextResponse.json({ error: "Ayah timings are missing. Detect timestamps first." }, { status: 400 });
  }

  // The key must belong to this user and match the upload id (anti-tampering).
  const expectedPrefix = `recitations/${user.id}/${uploadId}.`;
  if (!uploadId || !key.startsWith(expectedPrefix)) {
    return NextResponse.json({ error: "The upload does not match this recitation. Publish again." }, { status: 400 });
  }

  // Confirm the object actually landed in R2 and is within the size cap.
  const size = await objectSize(key);
  if (size == null) {
    return NextResponse.json({ error: "The uploaded audio was not found. Publish again." }, { status: 409 });
  }
  if (size > PUBLISH_LIMITS.maxAudioBytes) {
    return NextResponse.json({ error: "The audio file is larger than 60 MB. Choose a smaller file." }, { status: 413 });
  }

  await insertRecitation({
    id: uploadId,
    userId: user.id,
    isAnonymous,
    title,
    surahNumber,
    ayahStart,
    ayahEnd,
    reciterName,
    audioKey: key,
    audioUrl: publicUrl(key),
    mime: null,
    durationMs,
    timings,
  });

  return NextResponse.json({ id: uploadId }, { status: 201 });
}
