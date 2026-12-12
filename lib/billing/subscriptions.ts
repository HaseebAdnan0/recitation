// Paddle subscriptions in our database: SERVER ONLY.

import { readOwner } from "@/lib/billing/owner";
import type { SubscriptionChange } from "@/lib/billing/subscription-change";
import { dbExecute, dbQuery } from "@/lib/db/client";
import type { PaidPlanId } from "@/lib/plans/plans";
import { ensureSubscriptions } from "@/lib/plans/server";

export interface PaddleSubscription {
  plan: PaidPlanId;
  active: boolean;
  endsAt: Date | null;
  customerId: string;
  subscriptionId: string;
}

interface SubscriptionRow {
  plan: PaidPlanId;
  active: number;
  ends_at: Date | null;
  paddle_customer_id: string;
  paddle_subscription_id: string;
}

/** The subscription a user pays for, paused ones included, until it has fully ended. */
export async function paddleSubscription(userId: number): Promise<PaddleSubscription | null> {
  await ensureSubscriptions();
  const [row] = await dbQuery<SubscriptionRow>(
    `SELECT plan, active, ends_at, paddle_customer_id, paddle_subscription_id FROM subscriptions
      WHERE user_id = ? AND source = 'paddle' AND (ends_at IS NULL OR ends_at > UTC_TIMESTAMP())`,
    [userId],
  );
  if (!row) return null;
  return {
    plan: row.plan,
    active: Boolean(row.active),
    endsAt: row.ends_at,
    customerId: row.paddle_customer_id,
    subscriptionId: row.paddle_subscription_id,
  };
}

async function ownerOf(change: SubscriptionChange, ownerSecret: string): Promise<number | null> {
  const [row] = await dbQuery<{ user_id: number }>(
    "SELECT user_id FROM subscriptions WHERE paddle_subscription_id = ?",
    [change.subscriptionId],
  );
  return row?.user_id ?? readOwner(change.customData, ownerSecret);
}

/**
 * Store what an event says. Paddle repeats events and sends them out of order,
 * so only one newer than the last stored counts, decided inside the UPDATE.
 */
export async function applySubscriptionChange(change: SubscriptionChange, ownerSecret: string): Promise<void> {
  await ensureSubscriptions();
  const userId = await ownerOf(change, ownerSecret);
  if (userId === null) {
    console.warn(`paddle: no account matches subscription ${change.subscriptionId}`);
    return;
  }

  const current = await paddleSubscription(userId);
  if (current?.active && change.active && current.subscriptionId !== change.subscriptionId) {
    console.error(`paddle: user ${userId} pays for both ${current.subscriptionId} and ${change.subscriptionId}`);
  }

  const { plan, endsAt, customerId, subscriptionId, occurredAt } = change;
  const active = change.active ? 1 : 0;
  if (plan) {
    // IGNORE also covers an account deleted since the purchase.
    await dbExecute(
      `INSERT IGNORE INTO subscriptions
         (user_id, plan, source, active, ends_at, paddle_customer_id, paddle_subscription_id, paddle_occurred_at)
       VALUES (?, ?, 'paddle', ?, ?, ?, ?, ?)`,
      [userId, plan, active, endsAt, customerId, subscriptionId, occurredAt],
    );
  } else {
    console.warn(`paddle: subscription ${subscriptionId} has a price that is not set up here`);
  }

  // An old subscription ending must not switch off the one that replaced it.
  const mayReplaceAnother = change.active && plan !== null;
  await dbExecute(
    `UPDATE subscriptions
        SET plan = COALESCE(?, plan), active = ?, ends_at = ?, paddle_customer_id = ?,
            paddle_subscription_id = ?, paddle_occurred_at = ?
      WHERE user_id = ? AND source = 'paddle' AND paddle_occurred_at < ?
        ${mayReplaceAnother ? "" : "AND paddle_subscription_id = ?"}`,
    [
      plan,
      active,
      endsAt,
      customerId,
      subscriptionId,
      occurredAt,
      userId,
      occurredAt,
      ...(mayReplaceAnother ? [] : [subscriptionId]),
    ],
  );
}
