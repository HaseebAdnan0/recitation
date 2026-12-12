import { NextResponse } from "next/server";
import { portalUrl } from "@/lib/billing/paddle-api";
import { paddleFailed, requireSubscription } from "@/lib/billing/require-billing";

export const runtime = "nodejs";

/** POST: a link to the user's Paddle page for their card, invoices and canceling. */
export async function POST() {
  const billing = await requireSubscription();
  if (billing instanceof NextResponse) return billing;
  const { config, subscription } = billing;

  try {
    return NextResponse.json({ url: await portalUrl(config, subscription.customerId, subscription.subscriptionId) });
  } catch (err) {
    return paddleFailed("portal", err, "The billing page did not open. Try again.");
  }
}
