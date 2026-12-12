import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { canSaveAccounts } from "@/lib/publish/accounts-server";
import { disconnectYouTube } from "@/lib/publish/youtube-server";

export const runtime = "nodejs";

/** POST { accountId } — end AyahTV's access at Google and delete the saved channel. */
export async function POST(req: NextRequest) {
  if (!canSaveAccounts()) {
    return NextResponse.json({ error: "Saved YouTube channels are not set up on this server." }, { status: 503 });
  }
  const user = await requireUser("Sign in to disconnect YouTube.");
  if (user instanceof NextResponse) return user;

  const body = await req.json().catch(() => null);
  const isRevoked = await disconnectYouTube(user, String(body?.accountId ?? ""));
  return NextResponse.json({ ok: true, isRevoked });
}
