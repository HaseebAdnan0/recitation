import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { teamOverview } from "@/lib/team/server";

export const runtime = "nodejs";

/** GET /api/team: the user's own team, the one they joined, and invitations waiting for them. */
export async function GET() {
  const user = await requireUser("Sign in to see your team.");
  if (user instanceof NextResponse) return user;
  return NextResponse.json(await teamOverview(user), { headers: { "Cache-Control": "private, no-store" } });
}
