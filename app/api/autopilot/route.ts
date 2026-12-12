import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { autopilotLimitReached, requireAutopilotUser, SIGN_IN_MESSAGE } from "@/lib/autopilot/responses";
import { countAutopilots, createAutopilot, listAutopilots } from "@/lib/autopilot/server";
import { readAutopilot, type AutopilotOverview } from "@/lib/autopilot/types";
import { PLANS } from "@/lib/plans/plans";
import { readProject } from "@/lib/projects/server";

export const runtime = "nodejs";

/** GET /api/autopilot: the user's autopilots and their videos. Open on every plan, so old ones can be deleted. */
export async function GET() {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  const [autopilots, used] = await Promise.all([listAutopilots(user.id), countAutopilots(user)]);
  const overview: AutopilotOverview = { autopilots, used, limit: PLANS[user.plan].autopilots };
  return NextResponse.json(overview, { headers: { "Cache-Control": "private, no-store" } });
}

/** POST an `AutopilotInput`: save it and plan its first month. */
export async function POST(req: NextRequest) {
  const user = await requireAutopilotUser();
  if (user instanceof NextResponse) return user;
  const read = readAutopilot(await req.json().catch(() => null));
  if ("problem" in read) return NextResponse.json({ error: read.problem }, { status: 400 });
  const { input } = read;
  if (input.projectId && !(await readProject(input.projectId, user))) {
    return NextResponse.json({ error: "That project was deleted. Choose another style." }, { status: 404 });
  }
  return (await createAutopilot(user, input)) ? NextResponse.json({ ok: true }) : autopilotLimitReached(user);
}
