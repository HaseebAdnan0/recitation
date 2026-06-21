import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  revokeSessionValue,
  sessionCookieName,
  sessionCookieOptions,
} from "@/lib/auth/server";

export const runtime = "nodejs";

/** POST — revoke the current session and clear the cookie. */
export async function POST() {
  const store = await cookies();
  const value = store.get(sessionCookieName())?.value;
  if (value) {
    try {
      await revokeSessionValue(value);
    } catch (err) {
      console.error("auth/signout failed:", err);
    }
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookieName(), "", { ...sessionCookieOptions(0), maxAge: 0 });
  return res;
}
