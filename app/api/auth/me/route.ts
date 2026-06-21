import { NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db/client";
import { getSessionUser } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — the current signed-in user, or null. */
export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ user: null, disabled: true });
  }
  const user = await getSessionUser();
  return NextResponse.json({ user });
}
