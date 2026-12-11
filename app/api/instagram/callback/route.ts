import { NextRequest, NextResponse } from "next/server";
import { INSTAGRAM_CHANNEL, type InstagramResult } from "@/lib/publish/channel";
import {
  accountCookie,
  connectAccount,
  connectedAccount,
  cookieOptions,
  isInstagramConfigured,
  redirectUri,
  STATE_COOKIE,
} from "@/lib/publish/instagram-server";

export const runtime = "nodejs";

const MESSAGES: Record<InstagramResult, string> = {
  connected: "Instagram connected. Close this window and return to AyahTV.",
  cancelled: "Instagram was not connected. Close this window and return to AyahTV.",
  failed: "Connecting to Instagram failed. Close this window and try again.",
};

// The sign-in runs in a popup, so the page with the exported video stays open.
function popupResponse(result: InstagramResult): NextResponse {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Instagram | AyahTV</title></head>
<body style="background:#07090b;color:#ededed;font-family:system-ui;padding:2rem"><p>${MESSAGES[result]}</p>
<script>new BroadcastChannel(${JSON.stringify(INSTAGRAM_CHANNEL)}).postMessage(${JSON.stringify(result)});setTimeout(()=>window.close(),300);</script></body></html>`;
  const res = new NextResponse(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" },
  });
  res.cookies.set(STATE_COOKIE, "", cookieOptions(0));
  return res;
}

/** GET ?code&state — finish connecting an Instagram account. */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  if (params.get("error")) return popupResponse("cancelled");

  const code = params.get("code");
  const state = params.get("state");
  const expected = req.cookies.get(STATE_COOKIE)?.value;
  if (!isInstagramConfigured() || !code || !expected || state !== expected) return popupResponse("failed");

  try {
    const previous = await connectedAccount();
    const account = await connectAccount(code, redirectUri(req), previous?.id);
    const res = popupResponse("connected");
    res.cookies.set(...accountCookie(account));
    return res;
  } catch (err) {
    console.error("instagram/callback failed:", err instanceof Error ? err.message : "unknown error");
    return popupResponse("failed");
  }
}
