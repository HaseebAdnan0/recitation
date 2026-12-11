import { NextRequest, NextResponse } from "next/server";
import {
  consumeMagicToken,
  upsertUser,
  issueSession,
  sessionCookieName,
  sessionCookieOptions,
} from "@/lib/auth/server";
import { safeNextPath } from "@/lib/auth/next-path";

export const runtime = "nodejs";

/** GET ?token — consume a magic link, start a session, return to the page they came from. */
export async function GET(req: NextRequest) {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin).replace(/\/$/, "");
  const token = req.nextUrl.searchParams.get("token");
  const fail = NextResponse.redirect(`${base}/?signin=expired`);

  if (!token) return fail;

  let email: string | null = null;
  try {
    email = await consumeMagicToken(token);
  } catch (err) {
    console.error("auth/callback failed:", err);
    return fail;
  }
  if (!email) return fail;

  const userId = await upsertUser(email);
  const { value, maxAge } = await issueSession(userId);

  const res = NextResponse.redirect(`${base}${safeNextPath(req.nextUrl.searchParams.get("next"))}?signin=ok`);
  res.cookies.set(sessionCookieName(), value, sessionCookieOptions(maxAge));
  return res;
}
