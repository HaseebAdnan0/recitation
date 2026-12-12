import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { issueReviewToken } from "@/lib/review/server";

export const runtime = "nodejs";

/** POST: the secret address of an uploaded video. Any earlier address stops working. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("Sign in to make a review link.");
  if (user instanceof NextResponse) return user;
  const outcome = await issueReviewToken(user.id, (await params).id);
  if (outcome.status === "issued") return NextResponse.json({ path: `/review/${outcome.token}` });
  return outcome.status === "not-found"
    ? NextResponse.json({ error: "Review link not found." }, { status: 404 })
    : NextResponse.json({ error: "The video did not finish uploading. Try again." }, { status: 409 });
}
