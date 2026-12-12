import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/server";
import type { ConnectResult } from "@/lib/publish/channel";
import { popupResponse } from "@/lib/publish/connect-popup";
import { cookieOptions } from "@/lib/publish/instagram-server";
import { finishFlow } from "@/lib/publish/oauth-flow";
import {
  canSaveYouTube,
  connectYouTube,
  FLOW_COOKIE,
  googleClientSecret,
  youtubeRedirectUri,
} from "@/lib/publish/youtube-server";

export const runtime = "nodejs";

async function finishConnecting(req: NextRequest): Promise<ConnectResult> {
  const params = req.nextUrl.searchParams;
  if (params.get("error")) return "cancelled";

  const user = canSaveYouTube() ? await getSessionUser() : null;
  const code = params.get("code");
  if (!user || !code) return "failed";

  const cookie = req.cookies.get(FLOW_COOKIE)?.value;
  const verifier = finishFlow({ cookie, state: params.get("state"), userId: user.id }, googleClientSecret());
  if (!verifier) return "failed";
  return connectYouTube(user, { code, verifier, redirect: youtubeRedirectUri(req) });
}

/** GET ?code&state — finish connecting a YouTube channel. */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const result = await finishConnecting(req).catch((err): ConnectResult => {
    console.error("youtube/callback failed:", err instanceof Error ? err.message : "unknown error");
    return "failed";
  });
  const res = popupResponse("youtube", result);
  res.cookies.set(FLOW_COOKIE, "", cookieOptions(0));
  return res;
}
