// What the pricing and account pages know about billing: safe to import from client and server.

import type { PaidPlanId } from "@/lib/plans/plans";

export interface Subscription {
  plan: PaidPlanId;
  /** When a canceled plan stops, or null while it renews. */
  endsAt: string | null;
  paused: boolean;
}

export interface BillingStatus {
  /** What Paddle.js needs, or null where paid plans are not open. */
  paddle: { clientToken: string; sandbox: boolean; plansForSale: PaidPlanId[] } | null;
  /** The plan the user pays for, until it has fully ended. */
  subscription: Subscription | null;
  /** A plan an admin gave the user. */
  grant: PaidPlanId | null;
}

export const BILLING_CLOSED: BillingStatus = { paddle: null, subscription: null, grant: null };
