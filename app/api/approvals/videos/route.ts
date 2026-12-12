import { NextResponse } from "next/server";
import { setItemVideo } from "@/lib/approval/server";
import { requireUser } from "@/lib/auth/require-user";
import { planAllows, planWith } from "@/lib/plans/plans";

export const runtime = "nodejs";

/** PUT {itemId, reviewId}: the review video clients see with a planned video. Null removes it. */
export async function PUT(req: Request) {
  const user = await requireUser("Sign in to choose a video.");
  if (user instanceof NextResponse) return user;
  if (!planAllows(user.plan, "clientApproval")) {
    return NextResponse.json(
      { error: `Client approval needs the ${planWith("clientApproval").name} plan.` },
      { status: 403 },
    );
  }
  const { itemId, reviewId } = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (typeof itemId !== "string" || (reviewId !== null && typeof reviewId !== "string")) {
    return NextResponse.json({ error: "Choose a video." }, { status: 400 });
  }
  return (await setItemVideo(user.id, itemId, reviewId))
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Video not found." }, { status: 404 });
}
