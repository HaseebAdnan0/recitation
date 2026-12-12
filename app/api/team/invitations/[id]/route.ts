import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { PLANS } from "@/lib/plans/plans";
import { acceptInvitation, declineInvitation, type AcceptOutcome } from "@/lib/team/server";
import { readSeatId } from "@/lib/team/types";

export const runtime = "nodejs";

const SIGN_IN_MESSAGE = "Sign in to answer the invitation.";

const REFUSALS: Record<Exclude<AcceptOutcome, "joined">, { error: string; status: number }> = {
  "not-found": { error: "This invitation is no longer open.", status: 404 },
  "owns-team": { error: `You have a ${PLANS.team.name} plan of your own, so you can't join another team.`, status: 409 },
  "in-team": { error: "You are already on a team. Leave it first.", status: 409 },
};

interface Context {
  params: Promise<{ id: string }>;
}

/** POST: accept an invitation sent to the user's email. */
export async function POST(_req: Request, { params }: Context) {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  const seatId = readSeatId((await params).id);
  const outcome = seatId === null ? "not-found" : await acceptInvitation(user, seatId);
  if (outcome === "joined") return NextResponse.json({ ok: true });
  const { error, status } = REFUSALS[outcome];
  return NextResponse.json({ error }, { status });
}

/** DELETE: turn the invitation down. */
export async function DELETE(_req: Request, { params }: Context) {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  const seatId = readSeatId((await params).id);
  if (seatId === null || !(await declineInvitation(user, seatId))) {
    const { error, status } = REFUSALS["not-found"];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json({ ok: true });
}
