import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { listPlanItems } from "@/lib/content-plan/plan-items";
import { listPostedVideos } from "@/lib/content-plan/posted-videos";
import { readTime } from "@/lib/content-plan/read-input";

export const runtime = "nodejs";

/** GET ?from&until: the user's plans between two times, and every video they posted. */
export async function GET(req: NextRequest) {
  const user = await requireUser("Sign in to see your videos.");
  if (user instanceof NextResponse) return user;
  const from = readTime(req.nextUrl.searchParams.get("from"));
  const until = readTime(req.nextUrl.searchParams.get("until"));
  if (!from || !until) return NextResponse.json({ error: "Invalid dates." }, { status: 400 });
  const [items, posted] = await Promise.all([listPlanItems(user.id, from, until), listPostedVideos(user.id)]);
  return NextResponse.json({ items, posted }, { headers: { "Cache-Control": "private, no-store" } });
}
