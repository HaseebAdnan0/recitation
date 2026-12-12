import { NextResponse } from "next/server";
import { approvalNotFound, approvalsUnavailable } from "@/lib/approval/responses";
import { readApproval } from "@/lib/approval/server";

export const runtime = "nodejs";

/** GET: the planned videos behind an approval link. No account needed. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const unavailable = approvalsUnavailable();
  if (unavailable) return unavailable;
  const approval = await readApproval((await params).token);
  return approval
    ? NextResponse.json(approval, { headers: { "Cache-Control": "private, no-store" } })
    : approvalNotFound();
}
