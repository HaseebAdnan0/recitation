import { NextRequest, NextResponse } from "next/server";
import { connectedAccount, readAccountId } from "@/lib/publish/instagram-accounts";
import { createReel, InstagramError, ownsVideo } from "@/lib/publish/instagram-server";
import { INSTAGRAM_MAX_BYTES } from "@/lib/publish/limits";
import { readReelOptions, reelProblem } from "@/lib/publish/reel";
import { deleteObject, objectSize, publicUrl } from "@/lib/storage/r2";

export const runtime = "nodejs";

/** POST { accountId, key, ...ReelOptions } — hand an uploaded video to Instagram. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const account = await connectedAccount(readAccountId(body));
  if (!account) return NextResponse.json({ error: "Connect Instagram first." }, { status: 401 });

  const key = String(body?.key ?? "");
  const reel = readReelOptions(body);
  if (!ownsVideo(account, key)) {
    return NextResponse.json({ error: "Invalid request. Reload the page and try again." }, { status: 400 });
  }

  const problem = reelProblem(reel);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const size = await objectSize(key);
  if (size == null) {
    return NextResponse.json({ error: "The uploaded video was not found. Post again." }, { status: 409 });
  }
  if (size > INSTAGRAM_MAX_BYTES) {
    await deleteObject(key);
    return NextResponse.json({ error: "This video is larger than 300 MB." }, { status: 413 });
  }

  try {
    return NextResponse.json({ containerId: await createReel(account, publicUrl(key), reel) });
  } catch (err) {
    await deleteObject(key).catch(() => undefined);
    const reason = err instanceof InstagramError ? err.message : "Instagram did not respond. Post again.";
    return NextResponse.json({ error: reason }, { status: 502 });
  }
}
