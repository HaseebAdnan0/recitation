// Paddle settings: SERVER ONLY. Paid plans stay closed until every one but the Agency price is set.

import type { PaidPlanId } from "@/lib/plans/plans";

/** Paddle's price for each plan. A plan without one is not for sale. */
export type PlanPrices = Partial<Record<PaidPlanId, string>>;

export interface PaddleConfig {
  apiKey: string;
  clientToken: string;
  webhookSecret: string;
  prices: PlanPrices;
  sandbox: boolean;
}

/** Paddle starts every sandbox client-side token with this. */
const SANDBOX_TOKEN_PREFIX = "test_";

export function paddleConfig(): PaddleConfig | null {
  const { PADDLE_API_KEY, PADDLE_CLIENT_TOKEN, PADDLE_WEBHOOK_SECRET, PADDLE_PRICE_PRO, PADDLE_PRICE_TEAM, PADDLE_PRICE_AGENCY } =
    process.env;
  if (!PADDLE_API_KEY || !PADDLE_CLIENT_TOKEN || !PADDLE_WEBHOOK_SECRET || !PADDLE_PRICE_PRO || !PADDLE_PRICE_TEAM) {
    return null;
  }
  return {
    apiKey: PADDLE_API_KEY,
    clientToken: PADDLE_CLIENT_TOKEN,
    webhookSecret: PADDLE_WEBHOOK_SECRET,
    prices: { pro: PADDLE_PRICE_PRO, team: PADDLE_PRICE_TEAM, agency: PADDLE_PRICE_AGENCY || undefined },
    sandbox: PADDLE_CLIENT_TOKEN.startsWith(SANDBOX_TOKEN_PREFIX),
  };
}
