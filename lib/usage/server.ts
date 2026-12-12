// Monthly limit on automatic ayah detection, which costs us per minute: SERVER ONLY.

import { dbExecute, dbQuery } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";
import { PLANS } from "@/lib/plans/plans";
import { standingOf } from "@/lib/plans/server";
import type { AiUsage } from "@/lib/usage/limits";

// Mirrors lib/db/schema.sql.
const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS ai_usage (
  user_id BIGINT UNSIGNED NOT NULL,
  month   CHAR(7)         CHARACTER SET ascii NOT NULL,
  seconds INT UNSIGNED    NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, month),
  CONSTRAINT fk_usage_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const SECONDS_PER_MINUTE = 60;

/** The current month, UTC, e.g. "2026-12". */
function currentMonth(): string {
  return new Date().toISOString().slice(0, "2026-12".length);
}

async function usedSeconds(userId: number, month: string): Promise<number> {
  const [row] = await dbQuery<{ seconds: number }>("SELECT seconds FROM ai_usage WHERE user_id = ? AND month = ?", [
    userId,
    month,
  ]);
  return Number(row?.seconds ?? 0);
}

interface Allowance {
  /** Whose month the time counts against: the owner's, for everyone in a team. */
  accountId: number;
  limitMinutes: number;
  isShared: boolean;
}

/**
 * Time is counted where it is used: joining or leaving a team mid-month moves
 * nothing between the person's own month and the team's.
 */
async function allowanceOf(userId: number): Promise<Allowance> {
  const { plan, teamOwnerId } = await standingOf(userId);
  return {
    accountId: teamOwnerId ?? userId,
    limitMinutes: PLANS[plan].aiMinutes,
    isShared: teamOwnerId !== null,
  };
}

export async function aiUsage(userId: number): Promise<AiUsage> {
  await ensureTable(CREATE_TABLE);
  const { accountId, limitMinutes, isShared } = await allowanceOf(userId);
  const seconds = await usedSeconds(accountId, currentMonth());
  return { usedMinutes: Math.ceil(seconds / SECONDS_PER_MINUTE), limitMinutes, isShared };
}

/** Minutes used by every account together. */
export async function aiMinutesThisMonth(): Promise<number> {
  await ensureTable(CREATE_TABLE);
  const [row] = await dbQuery<{ seconds: string | null }>("SELECT SUM(seconds) AS seconds FROM ai_usage WHERE month = ?", [
    currentMonth(),
  ]);
  return Math.ceil(Number(row?.seconds ?? 0) / SECONDS_PER_MINUTE);
}

export type Reservation =
  | { ok: true; /** Give the time back, when the work failed. */ refund: () => Promise<void> }
  | { ok: false; remainingMinutes: number; limitMinutes: number; isShared: boolean };

/** Count audio against a user's month, or their team's, unless that would pass the limit. */
export async function reserveAiTime(userId: number, audioSeconds: number): Promise<Reservation> {
  await ensureTable(CREATE_TABLE);
  const { accountId, limitMinutes, isShared } = await allowanceOf(userId);
  const limitSeconds = limitMinutes * SECONDS_PER_MINUTE;
  const month = currentMonth();
  const seconds = Math.ceil(audioSeconds);
  await dbExecute("INSERT IGNORE INTO ai_usage (user_id, month) VALUES (?, ?)", [accountId, month]);
  const { affectedRows } = await dbExecute(
    "UPDATE ai_usage SET seconds = seconds + ? WHERE user_id = ? AND month = ? AND seconds + ? <= ?",
    [seconds, accountId, month, seconds, limitSeconds],
  );
  if (affectedRows === 0) {
    const left = limitSeconds - (await usedSeconds(accountId, month));
    return { ok: false, remainingMinutes: Math.max(0, Math.floor(left / SECONDS_PER_MINUTE)), limitMinutes, isShared };
  }
  const refund = async () => {
    await dbExecute("UPDATE ai_usage SET seconds = seconds - LEAST(seconds, ?) WHERE user_id = ? AND month = ?", [
      seconds,
      accountId,
      month,
    ]);
  };
  return { ok: true, refund };
}
