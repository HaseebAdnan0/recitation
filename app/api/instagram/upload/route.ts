import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectedAccount, readAccountId } from "@/lib/publish/instagram-accounts";
import { VIDEO_PREFIX } from "@/lib/publish/instagram-server";
import { deleteObjectsOlderThan, presignUpload } from "@/lib/storage/r2";

export const runtime = "nodejs";

const UPLOAD_TTL_SEC = 60 * 60;
const ABANDONED_AFTER_MS = 24 * 60 * 60 * 1000;

/** POST { accountId } — a link the browser uses to upload the video to temporary storage. */
export async function POST(req: NextRequest) {
  const account = await connectedAccount(readAccountId(await req.json().catch(() => null)));
  if (!account) return NextResponse.json({ error: "Connect Instagram first." }, { status: 401 });

  try {
    await deleteObjectsOlderThan(VIDEO_PREFIX, new Date(Date.now() - ABANDONED_AFTER_MS));
  } catch (err) {
    console.error("instagram/upload cleanup failed:", err);
  }

  const key = `${VIDEO_PREFIX}${account.id}/${randomUUID()}.mp4`;
  return NextResponse.json({ key, putUrl: await presignUpload(key, "video/mp4", UPLOAD_TTL_SEC) });
}
