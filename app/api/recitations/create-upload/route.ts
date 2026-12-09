import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { isDbConfigured } from "@/lib/db/client";
import { isR2Configured, presignUpload, publicUrl } from "@/lib/storage/r2";
import { getSessionUser } from "@/lib/auth/server";

export const runtime = "nodejs";

// Map common audio MIME types to a file extension for the stored object key.
const EXT_BY_MIME: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/ogg": "ogg",
  "audio/webm": "webm",
  "audio/flac": "flac",
};

/**
 * POST { contentType } — mint a presigned PUT URL so the browser uploads the
 * audio straight to R2. The key is namespaced by user id, so finalize can
 * verify the uploader owns it.
 */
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

  let contentType = "";
  try {
    const body = await req.json();
    contentType = String(body?.contentType ?? "").toLowerCase();
  } catch {
    return NextResponse.json({ error: "Invalid request. Reload the page and try again." }, { status: 400 });
  }

  if (!contentType.startsWith("audio/")) {
    return NextResponse.json({ error: "This file type is not audio. Choose an audio file." }, { status: 400 });
  }

  const ext = EXT_BY_MIME[contentType] ?? "bin";
  const id = randomUUID();
  const key = `recitations/${user.id}/${id}.${ext}`;
  const putUrl = await presignUpload(key, contentType);

  return NextResponse.json({
    uploadId: id,
    key,
    putUrl,
    publicUrl: publicUrl(key),
  });
}
