import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { FLOW_TTL_SEC, startFlow } from "@/lib/publish/oauth-flow";
import { canSaveYouTube, FLOW_COOKIE, googleClientSecret, youtubeAuthorizeUrl } from "@/lib/publish/youtube-server";
import { cookieOptions } from "@/lib/publish/instagram-server";

export const runtime = "nodejs";

/** GET — send the browser to Google to approve the connection. */
export async function GET(req: NextRequest) {
  if (!canSaveYouTube()) {
    return NextResponse.json({ error: "Saved YouTube channels are not set up on this server." }, { status: 503 });
  }
  const user = await requireUser("Sign in to connect YouTube.");
  if (user instanceof NextResponse) return user;

  const flow = startFlow(user.id, googleClientSecret());
  const res = NextResponse.redirect(youtubeAuthorizeUrl(req, flow));
  res.headers.set("Cache-Control", "private, no-store");
  res.cookies.set(FLOW_COOKIE, flow.cookie, cookieOptions(FLOW_TTL_SEC));
  return res;
}
