// Videos that went out, and their numbers: SERVER ONLY.

import { randomUUID } from "node:crypto";
import { ensurePlanItems } from "@/lib/content-plan/plan-items";
import type { NewPostedVideo, PostedVideo, PostPlatform } from "@/lib/content-plan/types";
import { dbExecute, dbQuery } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";

// Mirrors lib/db/schema.sql.
const CREATE_POSTED_VIDEOS = `CREATE TABLE IF NOT EXISTS posted_videos (
  id             CHAR(36)        CHARACTER SET ascii NOT NULL,
  user_id        BIGINT UNSIGNED NOT NULL,
  platform       ENUM('youtube','instagram','tiktok','facebook') NOT NULL,
  url            VARCHAR(500)    NOT NULL,
  external_id    VARCHAR(100)    CHARACTER SET ascii NULL,
  title          VARCHAR(160)    NOT NULL,
  surah          SMALLINT UNSIGNED NULL,
  from_ayah      SMALLINT UNSIGNED NULL,
  to_ayah        SMALLINT UNSIGNED NULL,
  reciter        VARCHAR(120)    NULL,
  duration_ms    INT UNSIGNED    NULL,
  plan_item_id   CHAR(36)        CHARACTER SET ascii NULL,
  posted_at      DATETIME        NOT NULL,
  views          BIGINT UNSIGNED NULL,
  likes          BIGINT UNSIGNED NULL,
  stats_at       DATETIME        NULL,
  stats_tried_at DATETIME        NULL,
  created_at     TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_posted_user (user_id, posted_at),
  KEY idx_posted_plan_item (plan_item_id),
  CONSTRAINT fk_posted_user      FOREIGN KEY (user_id)      REFERENCES users(id)      ON DELETE CASCADE,
  CONSTRAINT fk_posted_plan_item FOREIGN KEY (plan_item_id) REFERENCES plan_items(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const NUMBERS_FRESH_HOURS = 1;
const NUMBERS_BATCH = 50;

async function ensurePostedVideos(): Promise<void> {
  await ensurePlanItems();
  await ensureTable(CREATE_POSTED_VIDEOS);
}

interface PostedVideoRow {
  id: string;
  platform: PostPlatform;
  url: string;
  external_id: string | null;
  title: string;
  surah: number | null;
  from_ayah: number | null;
  to_ayah: number | null;
  reciter: string | null;
  duration_ms: number | null;
  plan_item_id: string | null;
  posted_at: Date;
  views: number | null;
  likes: number | null;
  stats_at: Date | null;
}

function toPostedVideo(row: PostedVideoRow): PostedVideo {
  const { surah, from_ayah: fromAyah, to_ayah: toAyah } = row;
  return {
    id: row.id,
    platform: row.platform,
    url: row.url,
    externalId: row.external_id,
    title: row.title,
    passage: surah && fromAyah && toAyah ? { surah, fromAyah, toAyah } : null,
    reciter: row.reciter,
    durationMs: row.duration_ms,
    planItemId: row.plan_item_id,
    postedAt: row.posted_at.toISOString(),
    views: row.views,
    likes: row.likes,
    statsAt: row.stats_at?.toISOString() ?? null,
  };
}

/** Every video the user posted, newest first. */
export async function listPostedVideos(userId: number): Promise<PostedVideo[]> {
  await ensurePostedVideos();
  const rows = await dbQuery<PostedVideoRow>(
    "SELECT * FROM posted_videos WHERE user_id = ? ORDER BY posted_at DESC",
    [userId],
  );
  return rows.map(toPostedVideo);
}

/** The user's plan item a post belongs to: the one named, or the next one made from the same project. */
async function planItemFor(
  userId: number,
  { planItemId, platform }: NewPostedVideo,
  projectId: string | null,
): Promise<string | null> {
  const [item] = planItemId
    ? await dbQuery<{ id: string }>("SELECT id FROM plan_items WHERE id = ? AND user_id = ?", [planItemId, userId])
    : await dbQuery<{ id: string }>(
        `SELECT id FROM plan_items WHERE project_id = ? AND user_id = ? AND FIND_IN_SET(?, platforms)
          ORDER BY status = 'posted', post_at LIMIT 1`,
        [projectId, userId, platform],
      );
  return item?.id ?? null;
}

/** Keep a record of a post, and mark the plan item it belongs to as posted. */
export async function createPostedVideo(
  userId: number,
  video: NewPostedVideo,
  projectId: string | null,
): Promise<PostedVideo> {
  await ensurePostedVideos();
  const id = randomUUID();
  const planItemId = await planItemFor(userId, video, projectId);
  const { platform, url, externalId, title, passage, reciter, durationMs, postedAt } = video;
  await dbExecute(
    `INSERT INTO posted_videos
       (id, user_id, platform, url, external_id, title, surah, from_ayah, to_ayah, reciter, duration_ms,
        plan_item_id, posted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      userId,
      platform,
      url,
      externalId,
      title,
      passage?.surah ?? null,
      passage?.fromAyah ?? null,
      passage?.toAyah ?? null,
      reciter,
      durationMs,
      planItemId,
      new Date(postedAt),
    ],
  );
  if (planItemId) {
    await dbExecute("UPDATE plan_items SET status = 'posted' WHERE id = ? AND user_id = ?", [planItemId, userId]);
  }
  return { ...video, id, planItemId, views: null, likes: null, statsAt: null };
}

/** Forget a post. Its plan item counts as made again once no other post belongs to it. */
export async function deletePostedVideo(userId: number, id: string): Promise<boolean> {
  await ensurePostedVideos();
  const [video] = await dbQuery<{ plan_item_id: string | null }>(
    "SELECT plan_item_id FROM posted_videos WHERE id = ? AND user_id = ?",
    [id, userId],
  );
  if (!video) return false;
  await dbExecute("DELETE FROM posted_videos WHERE id = ? AND user_id = ?", [id, userId]);
  if (video.plan_item_id) {
    await dbExecute(
      `UPDATE plan_items SET status = 'made' WHERE id = ? AND user_id = ?
         AND NOT EXISTS (SELECT 1 FROM posted_videos v WHERE v.plan_item_id = plan_items.id)`,
      [video.plan_item_id, userId],
    );
  }
  return true;
}

export interface VideoNumbers {
  views: number | null;
  likes: number | null;
}

/** The user's Instagram posts whose numbers are due to be read again, longest waiting first. */
export async function videosDueNumbers(userId: number): Promise<Array<{ id: string; externalId: string }>> {
  await ensurePostedVideos();
  return dbQuery(
    `SELECT id, external_id AS externalId FROM posted_videos
      WHERE user_id = ? AND platform = 'instagram' AND external_id IS NOT NULL
        AND (stats_tried_at IS NULL OR stats_tried_at < UTC_TIMESTAMP() - INTERVAL ${NUMBERS_FRESH_HOURS} HOUR)
      ORDER BY stats_tried_at LIMIT ${NUMBERS_BATCH}`,
    [userId],
  );
}

/** Keep the numbers just read. Null means the platform gave none, so the earlier ones stay. */
export async function saveNumbers(userId: number, id: string, numbers: VideoNumbers | null): Promise<void> {
  if (!numbers) {
    await dbExecute("UPDATE posted_videos SET stats_tried_at = UTC_TIMESTAMP() WHERE id = ? AND user_id = ?", [
      id,
      userId,
    ]);
    return;
  }
  await dbExecute(
    `UPDATE posted_videos SET views = COALESCE(?, views), likes = COALESCE(?, likes),
            stats_at = UTC_TIMESTAMP(), stats_tried_at = UTC_TIMESTAMP()
      WHERE id = ? AND user_id = ?`,
    [numbers.views, numbers.likes, id, userId],
  );
}
