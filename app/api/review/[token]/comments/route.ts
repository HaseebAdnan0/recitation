import { NextResponse } from "next/server";
import { reviewNotFound, reviewsUnavailable } from "@/lib/review/responses";
import { addReviewComment } from "@/lib/review/server";
import { readComment } from "@/lib/review/types";

export const runtime = "nodejs";

/** POST {author, text, atMs}: comment on a moment of the video. No account needed. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const unavailable = reviewsUnavailable();
  if (unavailable) return unavailable;
  const input = readComment(await req.json().catch(() => null));
  if (!input) return NextResponse.json({ error: "Enter your name and a comment." }, { status: 400 });

  const outcome = await addReviewComment((await params).token, input);
  switch (outcome.status) {
    case "added":
      return NextResponse.json({ comment: outcome.comment });
    case "too-fast":
      return NextResponse.json({ error: "Too many comments at once. Wait a minute and try again." }, { status: 429 });
    case "full":
      return NextResponse.json({ error: "This video can't take any more comments." }, { status: 409 });
    default:
      return reviewNotFound();
  }
}
