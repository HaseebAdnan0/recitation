import { NextResponse } from "next/server";
import { reviewNotFound, reviewsUnavailable } from "@/lib/review/responses";
import { readReview } from "@/lib/review/server";

export const runtime = "nodejs";

/** GET: the video and comments behind a review link. No account needed. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const unavailable = reviewsUnavailable();
  if (unavailable) return unavailable;
  const review = await readReview((await params).token);
  return review
    ? NextResponse.json(review, { headers: { "Cache-Control": "private, no-store" } })
    : reviewNotFound();
}
