// Planned videos: SERVER ONLY.

import { randomUUID } from "node:crypto";
import { dbExecute, dbQuery } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";
import type { NewPlanItem, PlanItem, PlanStatus, PostPlatform } from "@/lib/content-plan/types";

// Mirrors lib/db/schema.sql.
const CREATE_PLAN_ITEMS = `CREATE TABLE IF NOT EXISTS plan_items (
  id           CHAR(36)        CHARACTER SET ascii NOT NULL,
  user_id      BIGINT UNSIGNED NOT NULL,
  title        VARCHAR(160)    NOT NULL,
  surah        SMALLINT UNSIGNED NULL,
  from_ayah    SMALLINT UNSIGNED NULL,
  to_ayah      SMALLINT UNSIGNED NULL,
  reciter      VARCHAR(120)    NULL,
  platforms    VARCHAR(80)     CHARACTER SET ascii NOT NULL,
  post_at      DATETIME        NOT NULL,
  status       ENUM('planned','made','posted') NOT NULL DEFAULT 'planned',
  project_id   CHAR(36)        CHARACTER SET ascii NULL,
  autopilot_id CHAR(36)        CHARACTER SET ascii NULL,
  created_at   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_plan_item_user (user_id, post_at),
  KEY idx_plan_item_autopilot (autopilot_id),
  CONSTRAINT fk_plan_item_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

export function ensurePlanItems(): Promise<unknown> {
  return ensureTable(CREATE_PLAN_ITEMS);
}

interface PlanItemRow {
  id: string;
  title: string;
  surah: number | null;
  from_ayah: number | null;
  to_ayah: number | null;
  reciter: string | null;
  platforms: string;
  post_at: Date;
  status: PlanStatus;
  project_id: string | null;
  autopilot_id: string | null;
}

function toPlanItem(row: PlanItemRow): PlanItem {
  const { surah, from_ayah: fromAyah, to_ayah: toAyah } = row;
  return {
    id: row.id,
    title: row.title,
    passage: surah && fromAyah && toAyah ? { surah, fromAyah, toAyah } : null,
    reciter: row.reciter,
    platforms: row.platforms.split(",").filter(Boolean) as PostPlatform[],
    postAt: new Date(row.post_at).toISOString(),
    status: row.status,
    projectId: row.project_id,
    autopilotId: row.autopilot_id,
  };
}

/** A user's planned videos going out between two ISO times, soonest first. */
export async function listPlanItems(userId: number, from: string, until: string): Promise<PlanItem[]> {
  await ensurePlanItems();
  const rows = await dbQuery<PlanItemRow>(
    "SELECT * FROM plan_items WHERE user_id = ? AND post_at >= ? AND post_at < ? ORDER BY post_at",
    [userId, new Date(from), new Date(until)],
  );
  return rows.map(toPlanItem);
}

export async function createPlanItems(userId: number, items: NewPlanItem[]): Promise<PlanItem[]> {
  await ensurePlanItems();
  const created = items.map((item): PlanItem => ({ ...item, id: randomUUID(), status: "planned" }));
  for (const { id, title, passage, reciter, platforms, postAt, projectId, autopilotId } of created) {
    await dbExecute(
      `INSERT INTO plan_items
         (id, user_id, title, surah, from_ayah, to_ayah, reciter, platforms, post_at, project_id, autopilot_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        userId,
        title,
        passage?.surah ?? null,
        passage?.fromAyah ?? null,
        passage?.toAyah ?? null,
        reciter,
        platforms.join(","),
        new Date(postAt),
        projectId,
        autopilotId,
      ],
    );
  }
  return created;
}

/** The user's plan item, or null when they own no such item. */
export async function readPlanItemOf(userId: number, id: string): Promise<PlanItem | null> {
  await ensurePlanItems();
  const [row] = await dbQuery<PlanItemRow>("SELECT * FROM plan_items WHERE id = ? AND user_id = ?", [id, userId]);
  return row ? toPlanItem(row) : null;
}

export async function updatePlanItem(userId: number, item: PlanItem): Promise<void> {
  const { id, title, passage, reciter, platforms, postAt, status, projectId } = item;
  await ensurePlanItems();
  await dbExecute(
    `UPDATE plan_items SET title = ?, surah = ?, from_ayah = ?, to_ayah = ?, reciter = ?, platforms = ?,
            post_at = ?, status = ?, project_id = ?
      WHERE id = ? AND user_id = ?`,
    [
      title,
      passage?.surah ?? null,
      passage?.fromAyah ?? null,
      passage?.toAyah ?? null,
      reciter,
      platforms.join(","),
      new Date(postAt),
      status,
      projectId,
      id,
      userId,
    ],
  );
}

/** False when the user owns no such item. */
export async function deletePlanItem(userId: number, id: string): Promise<boolean> {
  await ensurePlanItems();
  const { affectedRows } = await dbExecute("DELETE FROM plan_items WHERE id = ? AND user_id = ?", [id, userId]);
  return affectedRows > 0;
}
