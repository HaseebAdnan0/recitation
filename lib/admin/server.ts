// Counts for the admin overview: SERVER ONLY.

import type { AdminOverview } from "@/lib/admin/types";
import { dbQuery } from "@/lib/db/client";
import { ensureSubscriptions, isActive } from "@/lib/plans/server";
import { aiMinutesThisMonth } from "@/lib/usage/server";

async function count(sql: string): Promise<number> {
  const [row] = await dbQuery<{ total: number }>(sql);
  return Number(row?.total ?? 0);
}

async function countPlans(source: "paddle" | "grant"): Promise<number> {
  await ensureSubscriptions();
  return count(`SELECT COUNT(*) AS total FROM subscriptions s WHERE s.source = '${source}' AND ${isActive("s")}`);
}

export async function adminOverview(): Promise<AdminOverview> {
  const [users, payingPlans, grantedPlans, openReports, aiMinutes] = await Promise.all([
    count("SELECT COUNT(*) AS total FROM users"),
    countPlans("paddle"),
    countPlans("grant"),
    count("SELECT COUNT(*) AS total FROM reports WHERE resolved_at IS NULL"),
    aiMinutesThisMonth(),
  ]);
  return { users, payingPlans, grantedPlans, openReports, aiMinutesThisMonth: aiMinutes };
}
