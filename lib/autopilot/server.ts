// Autopilots and the videos they plan: SERVER ONLY.

import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { nextPassages, passagesOfSet, passageTitle, type PassageSet } from "@/lib/autopilot/passages";
import { addDays, canPlanNextMonth, moveLateItems, PLAN_DAYS, postingSlots } from "@/lib/autopilot/schedule";
import { reciterName, type Autopilot, type AutopilotInput, type ItemProgress } from "@/lib/autopilot/types";
import { createPlanItems, ensurePlanItems } from "@/lib/content-plan/plan-items";
import type { NewPlanItem, PlanItem, PlanStatus, PostPlatform, VideoPassage } from "@/lib/content-plan/types";
import { dbExecute, dbQuery, withTransaction } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";
import { lockUser } from "@/lib/db/lock-user";
import { PLANS } from "@/lib/plans/plans";
import type { Standing } from "@/lib/plans/standing";
import { ensureTeamTables } from "@/lib/team/tables";

// Mirrors lib/db/schema.sql.
const CREATE_AUTOPILOTS = `CREATE TABLE IF NOT EXISTS autopilots (
  id            CHAR(36)          CHARACTER SET ascii NOT NULL,
  user_id       BIGINT UNSIGNED   NOT NULL,
  reciter_id    SMALLINT UNSIGNED NOT NULL,
  project_id    CHAR(36)          CHARACTER SET ascii NULL,
  passage_set   VARCHAR(20)       CHARACTER SET ascii NOT NULL,
  surah         SMALLINT UNSIGNED NULL,
  max_ayahs     SMALLINT UNSIGNED NOT NULL,
  weekdays      VARCHAR(20)       CHARACTER SET ascii NOT NULL,
  post_time     CHAR(5)           CHARACTER SET ascii NOT NULL,
  time_zone     VARCHAR(64)       CHARACTER SET ascii NOT NULL,
  platforms     VARCHAR(80)       CHARACTER SET ascii NOT NULL,
  paused        TINYINT(1)        NOT NULL DEFAULT 0,
  planned_until DATETIME          NOT NULL,
  created_at    TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_autopilot_user (user_id, created_at),
  CONSTRAINT fk_autopilot_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

/** How long a finished video stays listed after its time. */
const LISTED_DAYS_AFTER_POSTING = 7;

async function ensureAutopilotTables(): Promise<void> {
  await ensureTeamTables();
  await ensureTable(CREATE_AUTOPILOTS);
  await ensurePlanItems();
}

/** Who an autopilot is for, and the plan that limits how many there are. */
export interface AutopilotUser extends Standing {
  id: number;
}

/** Whose plan the autopilots count against: the owner's, for everyone in a team. */
const accountOf = ({ id, teamOwnerId }: AutopilotUser) => teamOwnerId ?? id;

// Takes the account's id twice.
const COUNT_AUTOPILOTS = `SELECT COUNT(*) AS used FROM autopilots
  WHERE user_id = ? OR user_id IN (SELECT member_id FROM team_members WHERE owner_id = ? AND member_id IS NOT NULL)`;

export async function countAutopilots(user: AutopilotUser): Promise<number> {
  await ensureAutopilotTables();
  const [row] = await dbQuery<{ used: number }>(COUNT_AUTOPILOTS, [accountOf(user), accountOf(user)]);
  return Number(row.used);
}

interface AutopilotRow {
  id: string;
  reciter_id: number;
  project_id: string | null;
  passage_set: PassageSet;
  surah: number | null;
  max_ayahs: number;
  weekdays: string;
  post_time: string;
  time_zone: string;
  platforms: string;
  paused: number;
  planned_until: Date;
}

function toAutopilot(row: AutopilotRow, items: PlanItem[]): Autopilot {
  return {
    id: row.id,
    reciterId: row.reciter_id,
    projectId: row.project_id,
    passageSet: row.passage_set,
    surah: row.surah,
    maxAyahs: row.max_ayahs,
    weekdays: row.weekdays.split(",").map(Number),
    time: row.post_time,
    timeZone: row.time_zone,
    platforms: row.platforms.split(",") as PostPlatform[],
    isPaused: Boolean(row.paused),
    plannedUntil: new Date(row.planned_until).toISOString(),
    items,
  };
}

interface PassageRow {
  surah: number | null;
  from_ayah: number | null;
  to_ayah: number | null;
}

interface ItemRow extends PassageRow {
  id: string;
  title: string;
  reciter: string | null;
  platforms: string;
  post_at: Date;
  status: PlanStatus;
  project_id: string | null;
  autopilot_id: string;
}

function toPassage({ surah, from_ayah: fromAyah, to_ayah: toAyah }: PassageRow): VideoPassage | null {
  return surah && fromAyah && toAyah ? { surah, fromAyah, toAyah } : null;
}

function toItem(row: ItemRow): PlanItem {
  return {
    id: row.id,
    title: row.title,
    passage: toPassage(row),
    reciter: row.reciter,
    platforms: row.platforms.split(",").filter(Boolean) as PostPlatform[],
    postAt: new Date(row.post_at).toISOString(),
    status: row.status,
    projectId: row.project_id,
    autopilotId: row.autopilot_id,
  };
}

/** The user's autopilots, newest first, each with its videos. */
export async function listAutopilots(userId: number): Promise<Autopilot[]> {
  await ensureAutopilotTables();
  const [rows, items] = await Promise.all([
    dbQuery<AutopilotRow>("SELECT * FROM autopilots WHERE user_id = ? ORDER BY created_at DESC, id", [userId]),
    dbQuery<ItemRow>(
      `SELECT * FROM plan_items
        WHERE user_id = ? AND autopilot_id IS NOT NULL AND (status = 'planned' OR post_at > ?)
        ORDER BY post_at`,
      [userId, addDays(new Date(), -LISTED_DAYS_AFTER_POSTING)],
    ),
  ]);
  return rows.map((row) => toAutopilot(row, items.filter((item) => item.autopilot_id === row.id).map(toItem)));
}

async function findAutopilot(id: string, userId: number): Promise<AutopilotRow | null> {
  await ensureAutopilotTables();
  const [row] = await dbQuery<AutopilotRow>("SELECT * FROM autopilots WHERE id = ? AND user_id = ?", [id, userId]);
  return row ?? null;
}

async function plannedPassages(autopilotId: string, userId: number): Promise<VideoPassage[]> {
  const rows = await dbQuery<PassageRow>(
    "SELECT surah, from_ayah, to_ayah FROM plan_items WHERE autopilot_id = ? AND user_id = ?",
    [autopilotId, userId],
  );
  return rows.map(toPassage).filter((passage) => passage !== null);
}

function monthOfItems(id: string, input: AutopilotInput, from: Date, alreadyPlanned: VideoPassage[]): NewPlanItem[] {
  const slots = postingSlots(input, from, PLAN_DAYS);
  const passages = nextPassages(passagesOfSet(input), slots.length, alreadyPlanned);
  return slots.map((slot, i) => ({
    title: passageTitle(passages[i]),
    passage: passages[i],
    reciter: reciterName(input.reciterId),
    platforms: input.platforms,
    postAt: slot.toISOString(),
    projectId: null,
    autopilotId: id,
  }));
}

/** False when the plan has no room for another autopilot. */
async function insertAutopilot(id: string, user: AutopilotUser, input: AutopilotInput, plannedUntil: Date): Promise<boolean> {
  return withTransaction(async (conn) => {
    await lockUser(conn, accountOf(user));
    const [[{ used }]] = await conn.execute<RowDataPacket[]>(COUNT_AUTOPILOTS, [accountOf(user), accountOf(user)]);
    if (Number(used) >= PLANS[user.plan].autopilots) return false;
    await conn.execute(
      `INSERT INTO autopilots
         (id, user_id, reciter_id, project_id, passage_set, surah, max_ayahs, weekdays, post_time, time_zone, platforms, planned_until)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        user.id,
        input.reciterId,
        input.projectId,
        input.passageSet,
        input.surah,
        input.maxAyahs,
        input.weekdays.join(","),
        input.time,
        input.timeZone,
        input.platforms.join(","),
        plannedUntil,
      ],
    );
    return true;
  });
}

/** Save an autopilot and plan its first month. False when the plan has no room for another. */
export async function createAutopilot(user: AutopilotUser, input: AutopilotInput): Promise<boolean> {
  await ensureAutopilotTables();
  const id = randomUUID();
  const now = new Date();
  if (!(await insertAutopilot(id, user, input, addDays(now, PLAN_DAYS)))) return false;
  try {
    await createPlanItems(user.id, monthOfItems(id, input, now, []));
  } catch (err) {
    await deleteAutopilot(id, user.id);
    throw err;
  }
  return true;
}

export type PlanOutcome = "planned" | "not-found" | "paused" | "too-early";

/** Add another month after what is planned already. */
export async function planNextMonth(id: string, userId: number): Promise<PlanOutcome> {
  const row = await findAutopilot(id, userId);
  if (!row) return "not-found";
  const autopilot = toAutopilot(row, []);
  if (autopilot.isPaused) return "paused";
  const now = new Date();
  if (!canPlanNextMonth(autopilot.plannedUntil, now)) return "too-early";

  const from = row.planned_until > now ? row.planned_until : now;
  // Only one of two requests at once gets to move the date, so a month is never planned twice.
  const { affectedRows } = await dbExecute(
    "UPDATE autopilots SET planned_until = ? WHERE id = ? AND planned_until = ?",
    [addDays(from, PLAN_DAYS), id, row.planned_until],
  );
  if (affectedRows === 0) return "too-early";
  await createPlanItems(userId, monthOfItems(id, autopilot, from, await plannedPassages(id, userId)));
  return "planned";
}

export async function pauseAutopilot(id: string, userId: number): Promise<boolean> {
  if (!(await findAutopilot(id, userId))) return false;
  await dbExecute("UPDATE autopilots SET paused = 1 WHERE id = ?", [id]);
  return true;
}

/** Carry on, giving the videos whose time has passed new times. */
export async function resumeAutopilot(id: string, userId: number): Promise<boolean> {
  const row = await findAutopilot(id, userId);
  if (!row) return false;
  const planned = await dbQuery<ItemRow>(
    "SELECT * FROM plan_items WHERE autopilot_id = ? AND user_id = ? AND status = 'planned'",
    [id, userId],
  );
  const moved = moveLateItems(planned.map(toItem), toAutopilot(row, []), new Date());
  for (const { id: itemId, postAt } of moved) {
    await dbExecute("UPDATE plan_items SET post_at = ? WHERE id = ? AND status = 'planned'", [postAt, itemId]);
  }
  await dbExecute("UPDATE autopilots SET paused = 0, planned_until = GREATEST(planned_until, ?) WHERE id = ?", [
    moved.at(-1)?.postAt ?? row.planned_until,
    id,
  ]);
  return true;
}

/** Delete an autopilot and the videos it planned that nobody has made yet. */
export async function deleteAutopilot(id: string, userId: number): Promise<boolean> {
  await ensureAutopilotTables();
  await dbExecute("DELETE FROM plan_items WHERE autopilot_id = ? AND user_id = ? AND status = 'planned'", [id, userId]);
  const { affectedRows } = await dbExecute("DELETE FROM autopilots WHERE id = ? AND user_id = ?", [id, userId]);
  return affectedRows > 0;
}

/** Note that an autopilot's video was made or posted. A posted one never goes back to made. */
export async function setItemProgress(itemId: string, userId: number, progress: ItemProgress): Promise<void> {
  await ensureAutopilotTables();
  await dbExecute(
    `UPDATE plan_items SET status = ?
      WHERE id = ? AND user_id = ? AND autopilot_id IS NOT NULL AND status <> 'posted'`,
    [progress, itemId, userId],
  );
}
