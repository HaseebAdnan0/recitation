import { NextRequest, NextResponse } from "next/server";
import type { ConnectResult } from "@/lib/publish/channel";
import { popupResponse } from "@/lib/publish/connect-popup";
import { rememberAccount } from "@/lib/publish/instagram-accounts";
import {
  connectAccount,
  cookieOptions,
  isInstagramConfigured,
  redirectUri,
  STATE_COOKIE,
} from "@/lib/publish/instagram-server";
import { isSameSecret } from "@/lib/publish/oauth-flow";

export const runtime = "nodejs";

async function finishConnecting(req: NextRequest): Promise<ConnectResult> {
  const params = req.nextUrl.searchParams;
  if (params.get("error")) return "cancelled";

  const code = params.get("code");
  const isExpected = isSameSecret(params.get("state"), req.cookies.get(STATE_COOKIE)?.value);
  if (!isInstagramConfigured() || !code || !isExpected) return "failed";
  return rememberAccount(await connectAccount(code, redirectUri(req)));
}

/** GET ?code&state — finish connecting an Instagram account. */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const result = await finishConnecting(req).catch((err): ConnectResult => {
    console.error("instagram/callback failed:", err instanceof Error ? err.message : "unknown error");
    return "failed";
  });
  const res = popupResponse("instagram", result);
  res.cookies.set(STATE_COOKIE, "", cookieOptions(0));
  return res;
}
