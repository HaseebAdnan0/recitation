import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { leaveTeam } from "@/lib/team/server";

export const runtime = "nodejs";

/** DELETE: leave the team the user joined. */
export async function DELETE() {
  const user = await requireUser("Sign in to leave your team.");
  if (user instanceof NextResponse) return user;
  return (await leaveTeam(user.id))
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "You are not on a team." }, { status: 404 });
}
