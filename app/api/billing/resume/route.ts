import { NextResponse } from "next/server";
import { undoCancellation } from "@/lib/billing/paddle-api";
import { billingError, paddleFailed, requireSubscription } from "@/lib/billing/require-billing";

export const runtime = "nodejs";

/** POST: keep a canceled plan that has not ended yet. */
export async function POST() {
  const billing = await requireSubscription();
  if (billing instanceof NextResponse) return billing;
  const { config, subscription } = billing;
  if (!subscription.endsAt) return billingError("Your plan is not canceled.", 409);

  try {
    await undoCancellation(config, subscription.subscriptionId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return paddleFailed("resume", err, "Your plan is still canceled. Try again.");
  }
}
