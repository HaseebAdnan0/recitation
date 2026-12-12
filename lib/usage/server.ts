// Monthly limit on automatic ayah detection, which costs us per minute: SERVER ONLY.

import { dbExecute, dbQuery } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";
import { PLANS } from "@/lib/plans/plans";
import { planOf } from "@/lib/plans/server";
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

async function monthlyMinutes(userId: number): Promise<number> {
  return PLANS[await planOf(userId)].aiMinutes;
}

export async function aiUsage(userId: number): Promise<AiUsage> {
  await ensureTable(CREATE_TABLE);
  const limitMinutes = await monthlyMinutes(userId);
  const seconds = await usedSeconds(userId, currentMonth());
  return { usedMinutes: Math.ceil(seconds / SECONDS_PER_MINUTE), limitMinutes };
}

export type Reservation =
  | { ok: true; /** Give the time back, when the work failed. */ refund: () => Promise<void> }
  | { ok: false; remainingMinutes: number; limitMinutes: number };

/** Count audio against a user's month, unless that would pass the limit. */
export async function reserveAiTime(userId: number, audioSeconds: number): Promise<Reservation> {
  await ensureTable(CREATE_TABLE);
  const limitMinutes = await monthlyMinutes(userId);
  const limitSeconds = limitMinutes * SECONDS_PER_MINUTE;
  const month = currentMonth();
  const seconds = Math.ceil(audioSeconds);
  await dbExecute("INSERT IGNORE INTO ai_usage (user_id, month) VALUES (?, ?)", [userId, month]);
  const { affectedRows } = await dbExecute(
    "UPDATE ai_usage SET seconds = seconds + ? WHERE user_id = ? AND month = ? AND seconds + ? <= ?",
    [seconds, userId, month, seconds, limitSeconds],
  );
  if (affectedRows === 0) {
    const left = limitSeconds - (await usedSeconds(userId, month));
    return { ok: false, remainingMinutes: Math.max(0, Math.floor(left / SECONDS_PER_MINUTE)), limitMinutes };
  }
  const refund = async () => {
    await dbExecute("UPDATE ai_usage SET seconds = seconds - LEAST(seconds, ?) WHERE user_id = ? AND month = ?", [
      seconds,
      userId,
      month,
    ]);
  };
  return { ok: true, refund };
}
