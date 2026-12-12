import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { exportUsage } from "@/lib/usage/exports";
import type { MonthlyUsage } from "@/lib/usage/limits";
import { aiUsage } from "@/lib/usage/server";

export const runtime = "nodejs";

/** GET /api/usage: how much ayah detection and exported video the user has had this month. */
export async function GET() {
  const user = await requireUser("Sign in to see your usage.");
  if (user instanceof NextResponse) return user;
  const [ai, exports] = await Promise.all([aiUsage(user.id), exportUsage(user)]);
  return NextResponse.json({ ...ai, exports } satisfies MonthlyUsage, { headers: { "Cache-Control": "private, no-store" } });
}
