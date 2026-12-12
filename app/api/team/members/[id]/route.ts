import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { removeSeat } from "@/lib/team/server";
import { readSeatId } from "@/lib/team/types";

export const runtime = "nodejs";

/** DELETE: take back a seat on the user's own team, joined or only invited. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("Sign in to manage your team.");
  if (user instanceof NextResponse) return user;
  const seatId = readSeatId((await params).id);
  if (seatId === null || !(await removeSeat(user.id, seatId))) {
    return NextResponse.json({ error: "This person is not on your team." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
