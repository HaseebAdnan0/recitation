// Calls to the Paddle Billing API: SERVER ONLY.

import type { PaddleConfig } from "@/lib/billing/config";
import { ownerData } from "@/lib/billing/owner";
import type { PaidPlanId } from "@/lib/plans/plans";

const API_VERSION = "1";
const TIMEOUT_MS = 20_000;
const CUSTOMER_EXISTS = "customer_already_exists";
const UNFINISHED_STATUSES = "active,trialing,past_due,paused";

export class PaddleError extends Error {
  constructor(
    readonly code: string,
    detail: string,
  ) {
    super(`${code}: ${detail}`);
  }
}

async function paddle<T>(config: PaddleConfig, method: "GET" | "POST" | "PATCH", path: string, body?: unknown): Promise<T> {
  const res = await fetch(`https://${config.sandbox ? "sandbox-api" : "api"}.paddle.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
      "Paddle-Version": API_VERSION,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const reply = (await res.json().catch(() => null)) as {
    data?: T;
    error?: { code?: string; detail?: string };
  } | null;
  if (!res.ok || reply?.data === undefined) {
    throw new PaddleError(reply?.error?.code ?? `http_${res.status}`, reply?.error?.detail ?? "no detail");
  }
  return reply.data;
}

interface Customer {
  id: string;
  email: string;
  status: "active" | "archived";
}

async function existingCustomer(config: PaddleConfig, email: string): Promise<string> {
  const query = new URLSearchParams({ email, status: "active,archived" });
  const customers = await paddle<Customer[]>(config, "GET", `/customers?${query}`);
  const customer = customers.find((found) => found.email.toLowerCase() === email.toLowerCase());
  if (!customer) throw new PaddleError(CUSTOMER_EXISTS, "but it was not found by email");
  if (customer.status === "archived") {
    await paddle(config, "PATCH", `/customers/${customer.id}`, { status: "active" });
  }
  return customer.id;
}

export async function customerFor(config: PaddleConfig, email: string): Promise<string> {
  try {
    return (await paddle<Customer>(config, "POST", "/customers", { email })).id;
  } catch (err) {
    if (err instanceof PaddleError && err.code === CUSTOMER_EXISTS) return existingCustomer(config, email);
    throw err;
  }
}

/** Asks Paddle itself, since our copy lags a moment behind a new purchase. */
export async function hasUnfinishedSubscription(config: PaddleConfig, customerId: string, userId: number): Promise<boolean> {
  const query = new URLSearchParams({ customer_id: customerId, status: UNFINISHED_STATUSES });
  const subscriptions = await paddle<{ custom_data: { user_id?: string } | null }[]>(
    config,
    "GET",
    `/subscriptions?${query}`,
  );
  return subscriptions.some((subscription) => subscription.custom_data?.user_id === String(userId));
}

function itemFor({ prices }: PaddleConfig, plan: PaidPlanId) {
  const price = prices[plan];
  if (!price) throw new Error(`No Paddle price is set for the ${plan} plan.`);
  return { price_id: price, quantity: 1 };
}

/** Start a purchase for the checkout to finish. Paddle copies the custom data to the subscription. */
export async function createCheckout(
  config: PaddleConfig,
  customerId: string,
  userId: number,
  plan: PaidPlanId,
): Promise<string> {
  const transaction = await paddle<{ id: string }>(config, "POST", "/transactions", {
    items: [itemFor(config, plan)],
    customer_id: customerId,
    custom_data: ownerData(userId, config.apiKey),
  });
  return transaction.id;
}

export async function changePlan(config: PaddleConfig, subscriptionId: string, plan: PaidPlanId): Promise<void> {
  await paddle(config, "PATCH", `/subscriptions/${subscriptionId}`, {
    items: [itemFor(config, plan)],
    proration_billing_mode: "prorated_immediately",
    on_payment_failure: "prevent_change",
  });
}

export async function undoCancellation(config: PaddleConfig, subscriptionId: string): Promise<void> {
  await paddle(config, "PATCH", `/subscriptions/${subscriptionId}`, { scheduled_change: null });
}

/** A short-lived link to the customer's own billing page at Paddle. */
export async function portalUrl(config: PaddleConfig, customerId: string, subscriptionId: string): Promise<string> {
  const session = await paddle<{ urls: { general: { overview: string } } }>(
    config,
    "POST",
    `/customers/${customerId}/portal-sessions`,
    { subscription_ids: [subscriptionId] },
  );
  return session.urls.general.overview;
}
