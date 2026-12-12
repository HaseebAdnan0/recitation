// Turns a Paddle webhook event into what it means for someone's plan.

import type { PlanPrices } from "@/lib/billing/config";
import { isPaidPlan, type PaidPlanId } from "@/lib/plans/plans";

export interface SubscriptionChange {
  subscriptionId: string;
  customerId: string;
  /** UTC, "2026-12-12 09:30:00.123456". Paddle's microseconds decide which event is newer. */
  occurredAt: string;
  /** Null when the price is not one we sell now, which leaves a known subscription's plan as it was. */
  plan: PaidPlanId | null;
  active: boolean;
  endsAt: Date | null;
  customData: unknown;
}

interface PaddleSubscriptionEvent {
  event_type?: unknown;
  occurred_at?: unknown;
  data?: {
    id?: unknown;
    customer_id?: unknown;
    status?: unknown;
    canceled_at?: string | null;
    scheduled_change?: { action?: string; effective_at?: string } | null;
    items?: { price?: { id?: string } | null }[] | null;
    custom_data?: unknown;
  } | null;
}

/** Paddle keeps retrying the card while past due, so the plan stays on until it gives up. */
const STATUSES_WITH_ACCESS = ["active", "trialing", "past_due"];
const STATUSES_WITHOUT_ACCESS = ["paused", "canceled"];

const MICROSECOND_DIGITS = 6;

function toSqlTime(value: unknown): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.(\d+))?Z$/.exec(String(value));
  if (!match) return null;
  const [, date, time, fraction = ""] = match;
  return `${date} ${time}.${fraction.slice(0, MICROSECOND_DIGITS).padEnd(MICROSECOND_DIGITS, "0")}`;
}

function toDate(value: string | null | undefined): Date | null {
  const date = new Date(value ?? NaN);
  return Number.isNaN(date.getTime()) ? null : date;
}

function planFor(priceIds: (string | undefined)[], prices: PlanPrices): PaidPlanId | null {
  const plans = Object.keys(prices).filter(isPaidPlan);
  return plans.reverse().find((plan) => prices[plan] && priceIds.includes(prices[plan])) ?? null;
}

/** Null for events that are not about a subscription we can read. */
export function readSubscriptionChange(event: unknown, prices: PlanPrices): SubscriptionChange | null {
  const { event_type: type, occurred_at: occurred, data } = (event ?? {}) as PaddleSubscriptionEvent;
  if (typeof type !== "string" || !type.startsWith("subscription.") || !data) return null;

  const occurredAt = toSqlTime(occurred);
  const status = String(data.status);
  const hasAccess = STATUSES_WITH_ACCESS.includes(status);
  if (!occurredAt || typeof data.id !== "string" || typeof data.customer_id !== "string") return null;
  if (!hasAccess && !STATUSES_WITHOUT_ACCESS.includes(status)) return null;

  // Canceling in the portal schedules the end for when the paid month is over.
  // The status turns to canceled only then, or at once if we cancel it by hand.
  const scheduledEnd = data.scheduled_change?.action === "cancel" ? data.scheduled_change.effective_at : null;
  const endsAt = toDate(status === "canceled" ? (data.canceled_at ?? String(occurred)) : scheduledEnd);

  return {
    subscriptionId: data.id,
    customerId: data.customer_id,
    occurredAt,
    plan: planFor((data.items ?? []).map((item) => item.price?.id), prices),
    active: hasAccess,
    endsAt,
    customData: data.custom_data,
  };
}
