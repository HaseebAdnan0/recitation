import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { deleteReview } from "@/lib/review/server";

export const runtime = "nodejs";

/** DELETE: stop the user's review link and delete its video and comments. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("Sign in to delete a review link.");
  if (user instanceof NextResponse) return user;
  return (await deleteReview(user.id, (await params).id))
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Review link not found." }, { status: 404 });
}
