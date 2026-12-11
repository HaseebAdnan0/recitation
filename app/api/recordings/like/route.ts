import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/server";
import { isDbConfigured } from "@/lib/db/client";
import { isRecordingId } from "@/lib/recordings/catalog";
import { setLike } from "@/lib/recordings/likes";

export const runtime = "nodejs";

/** POST /api/recordings/like {id, liked}: like a recording or take the like back. */
export async function POST(req: Request) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Likes are not set up on this server." }, { status: 503 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to like recordings." }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { id?: unknown; liked?: unknown } | null;
  if (!body || typeof body.liked !== "boolean") {
    return NextResponse.json({ error: "Say whether the recording is liked." }, { status: 400 });
  }
  if (!isRecordingId(body.id)) return NextResponse.json({ error: "Recording not found." }, { status: 404 });

  return NextResponse.json(await setLike(body.id, user.id, body.liked));
}
