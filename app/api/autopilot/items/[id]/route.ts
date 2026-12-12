import { NextRequest, NextResponse } from "next/server";
import { requireAutopilotUser } from "@/lib/autopilot/responses";
import { setItemProgress } from "@/lib/autopilot/server";

export const runtime = "nodejs";

/** PATCH {status: "made" | "posted"}: note what the browser did with a planned video. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireAutopilotUser();
  if (user instanceof NextResponse) return user;
  const body = (await req.json().catch(() => null)) as { status?: unknown } | null;
  if (body?.status !== "made" && body?.status !== "posted") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  await setItemProgress((await params).id, user.id, body.status);
  return NextResponse.json({ ok: true });
}
