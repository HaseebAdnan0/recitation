import { NextRequest, NextResponse } from "next/server";
import { connectedAccount, createReel, InstagramError, ownsVideo } from "@/lib/publish/instagram-server";
import { INSTAGRAM_CAPTION_MAX, INSTAGRAM_MAX_BYTES } from "@/lib/publish/limits";
import { deleteObject, objectSize, publicUrl } from "@/lib/storage/r2";

export const runtime = "nodejs";

/** POST { key, caption } — hand an uploaded video to Instagram. */
export async function POST(req: NextRequest) {
  const account = await connectedAccount();
  if (!account) return NextResponse.json({ error: "Connect Instagram first." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const key = String(body?.key ?? "");
  const caption = String(body?.caption ?? "").slice(0, INSTAGRAM_CAPTION_MAX);
  if (!ownsVideo(account, key)) {
    return NextResponse.json({ error: "Invalid request. Reload the page and try again." }, { status: 400 });
  }

  const size = await objectSize(key);
  if (size == null) {
    return NextResponse.json({ error: "The uploaded video was not found. Post again." }, { status: 409 });
  }
  if (size > INSTAGRAM_MAX_BYTES) {
    await deleteObject(key);
    return NextResponse.json({ error: "This video is larger than 300 MB." }, { status: 413 });
  }

  try {
    return NextResponse.json({ containerId: await createReel(account, publicUrl(key), caption) });
  } catch (err) {
    await deleteObject(key).catch(() => undefined);
    const reason = err instanceof InstagramError ? err.message : "Instagram did not respond. Post again.";
    return NextResponse.json({ error: reason }, { status: 502 });
  }
}
