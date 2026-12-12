import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { planAllows, planWith } from "@/lib/plans/plans";
import { ownReviews, startReview } from "@/lib/review/server";
import { readUpload, REVIEW_MAX_BYTES, REVIEW_MAX_MEGABYTES } from "@/lib/review/types";
import { isR2Configured } from "@/lib/storage/r2";

export const runtime = "nodejs";

const SIGN_IN_MESSAGE = "Sign in to make a review link.";

/** GET /api/reviews: the user's review links and the comments on them. */
export async function GET() {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  return NextResponse.json({ reviews: await ownReviews(user.id) }, { headers: { "Cache-Control": "private, no-store" } });
}

/** POST {title, bytes}: start a review link, with an address to upload the video to. */
export async function POST(req: NextRequest) {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  if (!planAllows(user.plan, "reviewLinks")) {
    return NextResponse.json({ error: `Review links need the ${planWith("reviewLinks").name} plan.` }, { status: 403 });
  }
  if (!isR2Configured()) {
    return NextResponse.json({ error: "Video storage is not set up on this server." }, { status: 503 });
  }
  const upload = readUpload(await req.json().catch(() => null));
  if (!upload) return NextResponse.json({ error: "Give the video a title." }, { status: 400 });
  if (upload.bytes > REVIEW_MAX_BYTES) {
    return NextResponse.json(
      { error: `This video is larger than ${REVIEW_MAX_MEGABYTES} MB. Export it at a lower resolution.` },
      { status: 413 },
    );
  }
  const started = await startReview(user.id, upload);
  return started
    ? NextResponse.json(started)
    : NextResponse.json({ error: "You have too many review links. Delete one first." }, { status: 409 });
}
