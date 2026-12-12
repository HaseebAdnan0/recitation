import { NextResponse } from "next/server";
import { approvalNotFound, approvalsUnavailable } from "@/lib/approval/responses";
import { addDecision } from "@/lib/approval/server";
import { readDecision } from "@/lib/approval/types";

export const runtime = "nodejs";

/** POST {itemId, author, decision, comment}: approve a planned video or ask for changes. No account needed. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const unavailable = approvalsUnavailable();
  if (unavailable) return unavailable;
  const input = readDecision(await req.json().catch(() => null));
  if (!input) {
    return NextResponse.json({ error: "Enter your name, and a comment when you ask for changes." }, { status: 400 });
  }
  const outcome = await addDecision((await params).token, input);
  switch (outcome.status) {
    case "added":
      return NextResponse.json({ decision: outcome.decision });
    case "too-fast":
      return NextResponse.json({ error: "Too many answers at once. Wait a minute and try again." }, { status: 429 });
    case "full":
      return NextResponse.json({ error: "This link can't take any more answers." }, { status: 409 });
    default:
      return approvalNotFound();
  }
}
