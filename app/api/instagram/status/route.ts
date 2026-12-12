import { NextRequest, NextResponse } from "next/server";
import { connectedAccount, readAccountId } from "@/lib/publish/instagram-accounts";
import {
  InstagramError,
  ownsVideo,
  publishReel,
  reelStatus,
} from "@/lib/publish/instagram-server";
import { deleteObject } from "@/lib/storage/r2";

export const runtime = "nodejs";

/** POST { accountId, key, containerId } — publish the reel once Instagram has processed it. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const account = await connectedAccount(readAccountId(body));
  if (!account) return NextResponse.json({ error: "Connect Instagram first." }, { status: 401 });

  const key = String(body?.key ?? "");
  const containerId = String(body?.containerId ?? "");
  if (!ownsVideo(account, key) || !/^\d+$/.test(containerId)) {
    return NextResponse.json({ error: "Invalid request. Reload the page and try again." }, { status: 400 });
  }

  try {
    const { status_code: code, status } = await reelStatus(account, containerId);
    if (code === "IN_PROGRESS") return NextResponse.json({ done: false });

    if (code === "ERROR" || code === "EXPIRED") {
      await deleteObject(key).catch(() => undefined);
      console.error("instagram rejected a video:", status);
      return NextResponse.json({ error: status ?? "Instagram rejected the video." }, { status: 422 });
    }

    // A retry after a lost response finds the reel already published.
    const reel = code === "FINISHED" ? await publishReel(account, containerId) : null;
    await deleteObject(key).catch(() => undefined);
    return NextResponse.json({ done: true, mediaId: reel?.id ?? null, permalink: reel?.permalink ?? null });
  } catch (err) {
    // The next check finds out whether the reel was published anyway.
    if (err instanceof InstagramError && err.isTemporary) {
      return NextResponse.json({ done: false, problem: err.message });
    }
    const reason = err instanceof InstagramError ? err.message : "Instagram did not respond. Check your profile before posting again.";
    return NextResponse.json({ error: reason }, { status: 502 });
  }
}
