import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { countAutopilots } from "@/lib/autopilot/server";
import type { SessionUser } from "@/lib/community/types";
import { planAllows, PLANS, planWith } from "@/lib/plans/plans";

export const SIGN_IN_MESSAGE = "Sign in to use Autopilot.";

/** The signed-in user on a plan with Autopilot, or the response to send to anyone else. */
export async function requireAutopilotUser(): Promise<SessionUser | NextResponse> {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse || planAllows(user.plan, "autopilot")) return user;
  return NextResponse.json({ error: `Autopilot needs the ${planWith("autopilot").name} plan.` }, { status: 403 });
}

/** Refuses one autopilot more than the plan has, naming how many it has. */
export function autopilotLimitReached({ plan }: SessionUser): NextResponse {
  const { name, autopilots } = PLANS[plan];
  const limit = autopilots === 1 ? "1 autopilot" : `${autopilots} autopilots`;
  return NextResponse.json({ error: `The ${name} plan has ${limit}. Delete one first.` }, { status: 409 });
}

/** The response to send when there are more autopilots than the plan has, as after a smaller plan. Null otherwise. */
export async function refuseOverLimit(user: SessionUser): Promise<NextResponse | null> {
  return (await countAutopilots(user)) > PLANS[user.plan].autopilots ? autopilotLimitReached(user) : null;
}

export const autopilotNotFound = () => NextResponse.json({ error: "This autopilot was deleted." }, { status: 404 });
