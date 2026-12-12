import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/server";
import { paddleConfig } from "@/lib/billing/config";
import { paddleSubscription } from "@/lib/billing/subscriptions";
import { BILLING_CLOSED, type BillingStatus } from "@/lib/billing/types";
import { isDbConfigured } from "@/lib/db/client";
import { grantedPlan } from "@/lib/plans/grants";
import { isPaidPlan, type PaidPlanId } from "@/lib/plans/plans";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function billingStatus(): Promise<BillingStatus> {
  if (!isDbConfigured()) return BILLING_CLOSED;
  const config = paddleConfig();
  const paddle = config && {
    clientToken: config.clientToken,
    sandbox: config.sandbox,
    plansForSale: Object.keys(config.prices).filter((plan) => isPaidPlan(plan) && Boolean(config.prices[plan])) as PaidPlanId[],
  };
  const user = await getSessionUser();
  if (!user) return { ...BILLING_CLOSED, paddle };

  const [subscription, grant] = await Promise.all([paddleSubscription(user.id), grantedPlan(user.id)]);
  return {
    paddle,
    grant,
    subscription: subscription && {
      plan: subscription.plan,
      endsAt: subscription.endsAt?.toISOString() ?? null,
      paused: !subscription.active,
    },
  };
}

/** GET: whether paid plans are open, and what the user has. */
export async function GET() {
  return NextResponse.json(await billingStatus(), { headers: { "Cache-Control": "private, no-store" } });
}
