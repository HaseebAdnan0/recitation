import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/server";
import type { SessionUser } from "@/lib/community/types";
import { isDbConfigured } from "@/lib/db/client";

/** The signed-in user, or the response to send when there isn't one. */
export async function requireUser(signInMessage: string): Promise<SessionUser | NextResponse> {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Accounts are not set up on this server." }, { status: 503 });
  }
  return (await getSessionUser()) ?? NextResponse.json({ error: signInMessage }, { status: 401 });
}

/** The signed-in admin, or the response to send to anyone else. */
export async function requireAdmin(): Promise<SessionUser | NextResponse> {
  const user = await requireUser("Sign in with an admin account.");
  if (user instanceof NextResponse || user.role === "admin") return user;
  return NextResponse.json({ error: "This page is for administrators." }, { status: 403 });
}
