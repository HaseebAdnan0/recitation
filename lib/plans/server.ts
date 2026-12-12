// Which plan an account is on: SERVER ONLY.

import { dbQuery } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";
import { isPaidPlan, type PaidPlanId, type PlanId } from "@/lib/plans/plans";

// Mirrors lib/db/schema.sql.
const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS subscriptions (
  user_id                BIGINT UNSIGNED NOT NULL,
  plan                   ENUM('pro','team') NOT NULL,
  source                 ENUM('paddle','grant') NOT NULL,
  active                 TINYINT(1)      NOT NULL DEFAULT 1,
  ends_at                DATETIME        NULL DEFAULT NULL,
  paddle_customer_id     VARCHAR(64)     NULL,
  paddle_subscription_id VARCHAR(64)     NULL,
  paddle_occurred_at     DATETIME(6)     NULL,
  updated_at             TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, source),
  UNIQUE KEY uq_subscription_paddle (paddle_subscription_id),
  CONSTRAINT fk_subscription_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

export function ensureSubscriptions(): Promise<unknown> {
  return ensureTable(CREATE_TABLE);
}

/** The best plan a user holds themselves, whether paid for or given. */
export async function ownPlan(userId: number): Promise<PlanId> {
  await ensureSubscriptions();
  const rows = await dbQuery<{ plan: PaidPlanId }>(
    `SELECT plan FROM subscriptions
      WHERE user_id = ? AND active = 1 AND (ends_at IS NULL OR ends_at > UTC_TIMESTAMP())`,
    [userId],
  );
  const plans = rows.map((row) => row.plan).filter(isPaidPlan);
  if (plans.includes("team")) return "team";
  return plans.includes("pro") ? "pro" : "free";
}

/** The plan whose features and limits apply to a user. */
export async function planOf(userId: number): Promise<PlanId> {
  return ownPlan(userId);
}
