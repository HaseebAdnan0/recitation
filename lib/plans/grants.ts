// Plans given for free by an admin: SERVER ONLY.

import { dbExecute, dbQuery } from "@/lib/db/client";
import type { PaidPlanId } from "@/lib/plans/plans";
import { ensureSubscriptions } from "@/lib/plans/server";

export interface PlanGrant {
  email: string;
  plan: PaidPlanId;
}

export async function listGrants(): Promise<PlanGrant[]> {
  await ensureSubscriptions();
  return dbQuery<PlanGrant>(
    `SELECT u.email, s.plan FROM subscriptions s JOIN users u ON u.id = s.user_id
      WHERE s.source = 'grant' AND s.active = 1 ORDER BY s.updated_at DESC`,
  );
}

export async function grantedPlan(userId: number): Promise<PaidPlanId | null> {
  await ensureSubscriptions();
  const [row] = await dbQuery<{ plan: PaidPlanId }>(
    `SELECT plan FROM subscriptions
      WHERE user_id = ? AND source = 'grant' AND active = 1 AND (ends_at IS NULL OR ends_at > UTC_TIMESTAMP())`,
    [userId],
  );
  return row?.plan ?? null;
}

/** False when no account uses the email. */
export async function grantPlan({ email, plan }: PlanGrant): Promise<boolean> {
  await ensureSubscriptions();
  const [user] = await dbQuery<{ id: number }>("SELECT id FROM users WHERE email = ?", [email]);
  if (!user) return false;
  await dbExecute(
    `INSERT INTO subscriptions (user_id, plan, source) VALUES (?, ?, 'grant')
     ON DUPLICATE KEY UPDATE plan = VALUES(plan), active = 1, ends_at = NULL`,
    [user.id, plan],
  );
  return true;
}

export async function removeGrant(email: string): Promise<void> {
  await ensureSubscriptions();
  await dbExecute(
    "DELETE s FROM subscriptions s JOIN users u ON u.id = s.user_id WHERE u.email = ? AND s.source = 'grant'",
    [email],
  );
}
