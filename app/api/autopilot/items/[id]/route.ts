import { NextRequest, NextResponse } from "next/server";
import { requireAutopilotUser } from "@/lib/autopilot/responses";
import { markMade } from "@/lib/autopilot/server";

export const runtime = "nodejs";

/** PATCH {status: "made"}: note that the browser made a planned video. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireAutopilotUser();
  if (user instanceof NextResponse) return user;
  const body = (await req.json().catch(() => null)) as { status?: unknown } | null;
  if (body?.status !== "made") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  await markMade((await params).id, user.id);
  return NextResponse.json({ ok: true });
}
