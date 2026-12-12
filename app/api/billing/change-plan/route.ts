import { NextRequest, NextResponse } from "next/server";
import { changePlan } from "@/lib/billing/paddle-api";
import { billingError, paddleFailed, requireSubscription } from "@/lib/billing/require-billing";
import { isPaidPlan, PLANS } from "@/lib/plans/plans";
import { teamFits } from "@/lib/team/server";

export const runtime = "nodejs";

/** POST { plan }: move a running subscription to another plan. */
export async function POST(req: NextRequest) {
  const billing = await requireSubscription();
  if (billing instanceof NextResponse) return billing;
  const { user, config, subscription } = billing;

  const body = await req.json().catch(() => null);
  const plan: unknown = body?.plan;
  if (!isPaidPlan(plan)) return billingError("Choose a plan.", 400);
  if (plan === subscription.plan) return billingError(`You are already on ${PLANS[plan].name}.`, 409);
  if (!subscription.active) return billingError("Your plan is paused. Manage it on your account page.", 409);
  if (subscription.endsAt) {
    return billingError("Your plan is canceled. Keep it on your account page first, then switch.", 409);
  }
  if (!(await teamFits(user.id, plan))) {
    return billingError(`${PLANS[plan].name} has ${PLANS[plan].seats} seats, you included. Remove people from your team first.`, 409);
  }

  try {
    await changePlan(config, subscription.subscriptionId, plan);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return paddleFailed("change-plan", err, "Your plan did not change. Check your card on your account page and try again.");
  }
}
