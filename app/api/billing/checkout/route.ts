import { NextRequest, NextResponse } from "next/server";
import { createCheckout, customerFor, hasUnfinishedSubscription } from "@/lib/billing/paddle-api";
import { billingError, paddleFailed, requireBilling } from "@/lib/billing/require-billing";
import { paddleSubscription } from "@/lib/billing/subscriptions";
import { isPaidPlan, PLANS } from "@/lib/plans/plans";
import { ownPlan } from "@/lib/plans/server";

export const runtime = "nodejs";

/** POST { plan }: start buying a plan. The purchase belongs to the signed-in user. */
export async function POST(req: NextRequest) {
  const billing = await requireBilling();
  if (billing instanceof NextResponse) return billing;
  const { user, config } = billing;

  const body = await req.json().catch(() => null);
  const plan: unknown = body?.plan;
  if (!isPaidPlan(plan)) return billingError("Choose a plan.", 400);

  if (await paddleSubscription(user.id)) {
    return billingError("You already have a paid plan. Change it on your account page.", 409);
  }
  const current = await ownPlan(user.id);
  if (PLANS[current].monthlyPrice >= PLANS[plan].monthlyPrice) {
    return billingError(`You already have ${PLANS[current].name} for free.`, 409);
  }

  try {
    const customerId = await customerFor(config, user.email);
    if (await hasUnfinishedSubscription(config, customerId, user.id)) {
      return billingError("You have already paid for a plan. Reload the page in a minute to see it.", 409);
    }
    return NextResponse.json({ transactionId: await createCheckout(config, customerId, user.id, plan) });
  } catch (err) {
    return paddleFailed("checkout", err, "The checkout did not open. Try again.");
  }
}
