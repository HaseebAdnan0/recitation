import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { autopilotNotFound, refuseOverLimit, requireAutopilotUser, SIGN_IN_MESSAGE } from "@/lib/autopilot/responses";
import { deleteAutopilot, pauseAutopilot, resumeAutopilot } from "@/lib/autopilot/server";

export const runtime = "nodejs";

interface Context {
  params: Promise<{ id: string }>;
}

/** PATCH {paused}: pause, or carry on and move videos whose time has passed. */
export async function PATCH(req: NextRequest, { params }: Context) {
  const user = await requireAutopilotUser();
  if (user instanceof NextResponse) return user;
  const body = (await req.json().catch(() => null)) as { paused?: unknown } | null;
  if (typeof body?.paused !== "boolean") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const refusal = body.paused ? null : await refuseOverLimit(user);
  if (refusal) return refusal;
  const { id } = await params;
  const isFound = await (body.paused ? pauseAutopilot(id, user.id) : resumeAutopilot(id, user.id));
  return isFound ? NextResponse.json({ ok: true }) : autopilotNotFound();
}

export async function DELETE(_req: NextRequest, { params }: Context) {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  return (await deleteAutopilot((await params).id, user.id)) ? NextResponse.json({ ok: true }) : autopilotNotFound();
}
