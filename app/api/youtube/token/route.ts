import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { canSaveYouTube, YouTubeAccessEnded, youtubeAccessToken } from "@/lib/publish/youtube-server";

export const runtime = "nodejs";

const CONNECT_AGAIN = "YouTube access ended. Connect the channel again.";

/** POST { accountId } — a short-lived Google token, so the browser uploads straight to YouTube. */
export async function POST(req: NextRequest) {
  if (!canSaveYouTube()) {
    return NextResponse.json({ error: "Saved YouTube channels are not set up on this server." }, { status: 503 });
  }
  const user = await requireUser("Sign in to upload to YouTube.");
  if (user instanceof NextResponse) return user;

  const body = await req.json().catch(() => null);
  try {
    const token = await youtubeAccessToken(user, String(body?.accountId ?? ""));
    if (!token) return NextResponse.json({ error: CONNECT_AGAIN }, { status: 404 });
    return NextResponse.json(token, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    if (err instanceof YouTubeAccessEnded) return NextResponse.json({ error: CONNECT_AGAIN }, { status: 409 });
    console.error("youtube/token failed:", err instanceof Error ? err.message : "unknown error");
    return NextResponse.json({ error: "Google did not respond. Try again." }, { status: 502 });
  }
}
