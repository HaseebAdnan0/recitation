// The page a platform's sign-in popup ends on: SERVER ONLY.

import { NextResponse } from "next/server";
import { PLATFORM_NAMES, type Platform } from "@/lib/publish/accounts";
import { accountChannel, type ConnectResult } from "@/lib/publish/channel";

const MESSAGES: Record<ConnectResult, (name: string) => string> = {
  connected: (name) => `${name} connected. Close this window and return to AyahTV.`,
  cancelled: (name) => `${name} was not connected. Close this window and return to AyahTV.`,
  failed: (name) => `Connecting to ${name} failed. Close this window and try again.`,
  limit: (name) => `Your plan has no room for another ${name} account. Close this window and return to AyahTV.`,
};

// The sign-in runs in a popup, so the page with the exported video stays open.
export function popupResponse(platform: Platform, result: ConnectResult): NextResponse {
  const name = PLATFORM_NAMES[platform];
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${name} | AyahTV</title></head>
<body style="background:#07090b;color:#ededed;font-family:system-ui;padding:2rem"><p>${MESSAGES[result](name)}</p>
<script>new BroadcastChannel(${JSON.stringify(accountChannel(platform))}).postMessage(${JSON.stringify(result)});setTimeout(()=>window.close(),300);</script></body></html>`;
  return new NextResponse(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" },
  });
}
