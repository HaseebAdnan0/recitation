import { NextResponse } from "next/server";
import { reviewNotFound, reviewsUnavailable } from "@/lib/review/responses";
import { approveReview } from "@/lib/review/server";
import { readReviewerName } from "@/lib/review/types";

export const runtime = "nodejs";

/** POST {author}: mark the video approved. No account needed. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const unavailable = reviewsUnavailable();
  if (unavailable) return unavailable;
  const author = readReviewerName(await req.json().catch(() => null));
  if (!author) return NextResponse.json({ error: "Enter your name." }, { status: 400 });
  return (await approveReview((await params).token, author)) ? NextResponse.json({ ok: true }) : reviewNotFound();
}
