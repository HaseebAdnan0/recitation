// Which plan an account is on: SERVER ONLY.

import { dbQuery } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";
import { bestPlan, isPaidPlan, planAllows, PLANS, type PaidPlanId, type PlanId } from "@/lib/plans/plans";
import { resolveStanding, type HeldPlan, type Standing } from "@/lib/plans/standing";
import { ensureTeamTables } from "@/lib/team/tables";

// Mirrors lib/db/schema.sql.
const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS subscriptions (
  user_id                BIGINT UNSIGNED NOT NULL,
  plan                   ENUM('pro','team','agency') NOT NULL,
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

// Tables made before the Agency plan don't know it.
const ADD_AGENCY = "ALTER TABLE subscriptions MODIFY plan ENUM('pro','team','agency') NOT NULL";

export async function ensureSubscriptions(): Promise<void> {
  await ensureTable(CREATE_TABLE);
  await ensureTable(ADD_AGENCY);
}

/** SQL list of the plans that can be shared with a team. */
export const TEAM_PLANS = Object.values(PLANS)
  .filter(({ id }) => planAllows(id, "teamSeats"))
  .map(({ id }) => `'${id}'`)
  .join(",");

/** SQL that is true for a subscription in force now. */
export function isActive(table: string): string {
  return `${table}.active = 1 AND (${table}.ends_at IS NULL OR ${table}.ends_at > UTC_TIMESTAMP())`;
}

/** The best plan a user holds themselves, whether paid for or given. */
export async function ownPlan(userId: number): Promise<PlanId> {
  await ensureSubscriptions();
  const rows = await dbQuery<{ plan: PaidPlanId }>(
    `SELECT s.plan FROM subscriptions s WHERE s.user_id = ? AND ${isActive("s")}`,
    [userId],
  );
  return bestPlan(rows.map((row) => row.plan).filter(isPaidPlan));
}

/** A user's plan and team, counting the plan of someone whose team they joined. */
export async function standingOf(userId: number): Promise<Standing> {
  await ensureSubscriptions();
  await ensureTeamTables();
  const held = await dbQuery<HeldPlan>(
    `SELECT s.user_id AS holderId, s.plan FROM subscriptions s
      WHERE s.user_id = ? AND ${isActive("s")}
     UNION ALL
     SELECT s.user_id AS holderId, s.plan FROM team_members m
       JOIN subscriptions s ON s.user_id = m.owner_id
      WHERE m.member_id = ? AND s.plan IN (${TEAM_PLANS}) AND ${isActive("s")}`,
    [userId, userId],
  );
  return resolveStanding(userId, held);
}

/** The plan whose features and limits apply to a user. */
export async function planOf(userId: number): Promise<PlanId> {
  return (await standingOf(userId)).plan;
}
