import { NextResponse } from "next/server";
import { ownApprovalNotFound } from "@/lib/approval/responses";
import { renewApprovalToken } from "@/lib/approval/server";
import { requireUser } from "@/lib/auth/require-user";

export const runtime = "nodejs";

/** POST: a new secret address for a link. The earlier address stops working. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("Sign in to make an approval link.");
  if (user instanceof NextResponse) return user;
  const token = await renewApprovalToken(user.id, (await params).id);
  return token ? NextResponse.json({ path: `/approval/${token}` }) : ownApprovalNotFound();
}
