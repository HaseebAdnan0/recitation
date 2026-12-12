// Monthly limit on the minutes of video made on the Free plan: SERVER ONLY.

import { randomUUID } from "node:crypto";
import { dbExecute, dbQuery } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";
import { PLANS, type PlanId } from "@/lib/plans/plans";
import type { ExportUsage } from "@/lib/usage/limits";
import { currentMonth, SECONDS_PER_MINUTE } from "@/lib/usage/month";

// Mirrors lib/db/schema.sql.
const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS video_exports (
  id      CHAR(36) CHARACTER SET ascii NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  month   CHAR(7)  CHARACTER SET ascii NOT NULL,
  seconds INT UNSIGNED    NOT NULL,
  PRIMARY KEY (id),
  KEY idx_exports_user_month (user_id, month),
  CONSTRAINT fk_exports_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

interface Exporter {
  id: number;
  plan: PlanId;
}

async function exportedSeconds(userId: number): Promise<number> {
  const [row] = await dbQuery<{ seconds: string | null }>(
    "SELECT SUM(seconds) AS seconds FROM video_exports WHERE user_id = ? AND month = ?",
    [userId, currentMonth()],
  );
  return Number(row?.seconds ?? 0);
}

/** This month's exported video, or null on a plan without a limit. */
export async function exportUsage({ id, plan }: Exporter): Promise<ExportUsage | null> {
  const limitMinutes = PLANS[plan].exportMinutes;
  if (limitMinutes === null) return null;
  await ensureTable(CREATE_TABLE);
  return { usedMinutes: Math.ceil((await exportedSeconds(id)) / SECONDS_PER_MINUTE), limitMinutes };
}

export type ExportReservation =
  | { ok: true; /** For giving the time back. Null when nothing is counted. */ exportId: string | null }
  | { ok: false; remainingMinutes: number; limitMinutes: number };

/** Count a video against the user's month, unless that would pass the limit. */
export async function reserveExport({ id, plan }: Exporter, videoSeconds: number): Promise<ExportReservation> {
  const limitMinutes = PLANS[plan].exportMinutes;
  if (limitMinutes === null) return { ok: true, exportId: null };
  await ensureTable(CREATE_TABLE);
  const exportId = randomUUID();
  const month = currentMonth();
  const seconds = Math.ceil(videoSeconds);
  const limitSeconds = limitMinutes * SECONDS_PER_MINUTE;
  const { affectedRows } = await dbExecute(
    `INSERT INTO video_exports (id, user_id, month, seconds)
     SELECT ?, ?, ?, ? FROM (SELECT COALESCE(SUM(seconds), 0) AS used FROM video_exports WHERE user_id = ? AND month = ?) AS so_far
     WHERE so_far.used + ? <= ?`,
    [exportId, id, month, seconds, id, month, seconds, limitSeconds],
  );
  if (affectedRows > 0) return { ok: true, exportId };
  const left = limitSeconds - (await exportedSeconds(id));
  return { ok: false, remainingMinutes: Math.max(0, Math.floor(left / SECONDS_PER_MINUTE)), limitMinutes };
}

/** Give back the time of a video that failed or was cancelled. */
export async function refundExport(userId: number, exportId: string): Promise<void> {
  await ensureTable(CREATE_TABLE);
  await dbExecute("DELETE FROM video_exports WHERE id = ? AND user_id = ?", [exportId, userId]);
}
