import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { aiUsage } from "@/lib/usage/server";

export const runtime = "nodejs";

/** GET /api/usage: how much automatic ayah detection the user has had this month. */
export async function GET() {
  const user = await requireUser("Sign in to see your usage.");
  if (user instanceof NextResponse) return user;
  return NextResponse.json(await aiUsage(user.id), { headers: { "Cache-Control": "private, no-store" } });
}
