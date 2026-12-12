import { NextResponse } from "next/server";
import { ownApprovalNotFound } from "@/lib/approval/responses";
import { deleteApproval } from "@/lib/approval/server";
import { requireUser } from "@/lib/auth/require-user";

export const runtime = "nodejs";

/** DELETE: stop the user's approval link and delete its decisions. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("Sign in to delete an approval link.");
  if (user instanceof NextResponse) return user;
  return (await deleteApproval(user.id, (await params).id)) ? NextResponse.json({ ok: true }) : ownApprovalNotFound();
}
