import { NextRequest, NextResponse } from "next/server";
import { autopilotNotFound, refuseOverLimit, requireAutopilotUser } from "@/lib/autopilot/responses";
import { planNextMonth } from "@/lib/autopilot/server";

export const runtime = "nodejs";

/** POST: plan the month after what is planned already. */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireAutopilotUser();
  if (user instanceof NextResponse) return user;
  const refusal = await refuseOverLimit(user);
  if (refusal) return refusal;
  const outcome = await planNextMonth((await params).id, user.id);
  if (outcome === "not-found") return autopilotNotFound();
  if (outcome === "paused") return NextResponse.json({ error: "Resume this autopilot first." }, { status: 409 });
  if (outcome === "too-early") return NextResponse.json({ error: "The next month is planned already." }, { status: 409 });
  return NextResponse.json({ ok: true });
}
