import { NextRequest, NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db/client";
import { isMailConfigured, sendMagicLink } from "@/lib/mail/mailer";
import {
  createMagicToken,
  recentTokenCount,
  isRateLimited,
} from "@/lib/auth/server";
import { safeNextPath } from "@/lib/auth/next-path";

export const runtime = "nodejs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** POST { email } — email a one-time magic sign-in link. */
export async function POST(req: NextRequest) {
  if (!isDbConfigured() || !isMailConfigured()) {
    return NextResponse.json(
      { error: "Sign-in is not configured on this server." },
      { status: 503 },
    );
  }

  let email = "";
  let next = "/";
  try {
    const body = await req.json();
    email = String(body?.email ?? "").trim().toLowerCase();
    next = safeNextPath(body?.next);
  } catch {
    return NextResponse.json({ error: "Invalid request. Reload the page and try again." }, { status: 400 });
  }

  if (!EMAIL_RE.test(email) || email.length > 255) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  if (isRateLimited(await recentTokenCount(email))) {
    return NextResponse.json(
      { error: "Too many requests. Wait a minute and try again." },
      { status: 429 },
    );
  }

  try {
    const token = await createMagicToken(email);
    const base = (process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin).replace(/\/$/, "");
    const url = `${base}/api/auth/callback?token=${encodeURIComponent(token)}&next=${encodeURIComponent(next)}`;
    await sendMagicLink(email, url);
  } catch (err) {
    console.error("auth/request failed:", err);
    return NextResponse.json(
      { error: "Sending the sign-in email failed. Try again." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
