// Paddle settings: SERVER ONLY. Paid plans stay closed until every one is set.

import type { PaidPlanId } from "@/lib/plans/plans";

export type PlanPrices = Record<PaidPlanId, string>;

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
  const { PADDLE_API_KEY, PADDLE_CLIENT_TOKEN, PADDLE_WEBHOOK_SECRET, PADDLE_PRICE_PRO, PADDLE_PRICE_TEAM } =
    process.env;
  if (!PADDLE_API_KEY || !PADDLE_CLIENT_TOKEN || !PADDLE_WEBHOOK_SECRET || !PADDLE_PRICE_PRO || !PADDLE_PRICE_TEAM) {
    return null;
  }
  return {
    apiKey: PADDLE_API_KEY,
    clientToken: PADDLE_CLIENT_TOKEN,
    webhookSecret: PADDLE_WEBHOOK_SECRET,
    prices: { pro: PADDLE_PRICE_PRO, team: PADDLE_PRICE_TEAM },
    sandbox: PADDLE_CLIENT_TOKEN.startsWith(SANDBOX_TOKEN_PREFIX),
  };
}
