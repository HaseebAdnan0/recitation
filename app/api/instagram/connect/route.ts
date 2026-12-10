import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  authorizeUrl,
  cookieOptions,
  isInstagramConfigured,
  STATE_COOKIE,
  STATE_TTL_SEC,
} from "@/lib/publish/instagram-server";

export const runtime = "nodejs";

/** GET — send the browser to Instagram to approve the connection. */
export async function GET(req: NextRequest) {
  if (!isInstagramConfigured()) {
    return NextResponse.json({ error: "Instagram is not configured on this server." }, { status: 503 });
  }
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(authorizeUrl(req, state));
  res.headers.set("Cache-Control", "private, no-store");
  res.cookies.set(STATE_COOKIE, state, cookieOptions(STATE_TTL_SEC));
  return res;
}
