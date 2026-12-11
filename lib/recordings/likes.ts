// Likes on library recordings and reciters: SERVER ONLY.

import { getSessionUser } from "@/lib/auth/server";
import { dbExecute, dbQuery, isDbConfigured } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";
import type { RecordingLike } from "@/lib/recordings/types";

// Mirrors lib/db/schema.sql.
const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS recording_likes (
  recording_id VARCHAR(255)    CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  user_id      BIGINT UNSIGNED NOT NULL,
  created_at   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (recording_id, user_id),
  KEY idx_recording_like_user (user_id),
  CONSTRAINT fk_recording_like_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

/** Every recording or reciter with likes. */
async function allLikes(viewerId: number | null): Promise<Map<string, RecordingLike>> {
  await ensureTable(CREATE_TABLE);
  const rows = await dbQuery<{ recording_id: string; likes: number; mine: number | string }>(
    `SELECT recording_id, COUNT(*) AS likes, SUM(user_id = ?) AS mine
       FROM recording_likes GROUP BY recording_id`,
    [viewerId ?? 0],
  );
  return new Map(rows.map((r) => [r.recording_id, { count: Number(r.likes), mine: Number(r.mine) > 0 }]));
}

/** Likes as the current viewer sees them, or null: the library works without them, so a database problem only turns them off. */
export async function loadLikes(): Promise<Map<string, RecordingLike> | null> {
  if (!isDbConfigured()) return null;
  try {
    const user = await getSessionUser();
    return await allLikes(user?.id ?? null);
  } catch (err) {
    console.error("Loading recording likes failed", err);
    return null;
  }
}

/** Set whether a user likes a recording or reciter, and return the fresh state. */
export async function setLike(likeId: string, userId: number, liked: boolean): Promise<RecordingLike> {
  await ensureTable(CREATE_TABLE);
  await dbExecute(
    liked
      ? "INSERT IGNORE INTO recording_likes (recording_id, user_id) VALUES (?, ?)"
      : "DELETE FROM recording_likes WHERE recording_id = ? AND user_id = ?",
    [likeId, userId],
  );
  const [row] = await dbQuery<{ likes: number }>(
    "SELECT COUNT(*) AS likes FROM recording_likes WHERE recording_id = ?",
    [likeId],
  );
  return { count: Number(row.likes), mine: liked };
}
