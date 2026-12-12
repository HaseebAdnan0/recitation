import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { createPlanItems } from "@/lib/content-plan/plan-items";
import { readPlanItem } from "@/lib/content-plan/read-input";

export const runtime = "nodejs";

/** POST: plan a video. */
export async function POST(req: NextRequest) {
  const user = await requireUser("Sign in to plan videos.");
  if (user instanceof NextResponse) return user;
  const item = readPlanItem(await req.json().catch(() => null));
  if (!item) return NextResponse.json({ error: "Check the title, ayahs, platforms and time." }, { status: 400 });
  const [created] = await createPlanItems(user.id, [{ ...item, autopilotId: null }]);
  return NextResponse.json({ item: created });
}
