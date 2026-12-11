// Likes on library recordings: SERVER ONLY.

import { dbExecute, dbQuery } from "@/lib/db/client";
import type { RecordingLike } from "@/lib/recordings/types";

// Mirrors lib/db/schema.sql, so a deploy needs no manual migration.
const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS recording_likes (
  recording_id VARCHAR(255)    CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  user_id      BIGINT UNSIGNED NOT NULL,
  created_at   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (recording_id, user_id),
  KEY idx_recording_like_user (user_id),
  CONSTRAINT fk_recording_like_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

let tableReady: Promise<unknown> | null = null;

function ensureTable(): Promise<unknown> {
  tableReady ??= dbExecute(CREATE_TABLE).catch((err) => {
    tableReady = null;
    throw err;
  });
  return tableReady;
}

/** Likes for every recording that has any. */
export async function likesByRecording(viewerId: number | null): Promise<Map<string, RecordingLike>> {
  await ensureTable();
  const rows = await dbQuery<{ recording_id: string; likes: number; mine: number | string }>(
    `SELECT recording_id, COUNT(*) AS likes, SUM(user_id = ?) AS mine
       FROM recording_likes GROUP BY recording_id`,
    [viewerId ?? 0],
  );
  return new Map(rows.map((r) => [r.recording_id, { count: Number(r.likes), mine: Number(r.mine) > 0 }]));
}

/** Set whether a user likes a recording, and return the fresh state. */
export async function setLike(recordingId: string, userId: number, liked: boolean): Promise<RecordingLike> {
  await ensureTable();
  await dbExecute(
    liked
      ? "INSERT IGNORE INTO recording_likes (recording_id, user_id) VALUES (?, ?)"
      : "DELETE FROM recording_likes WHERE recording_id = ? AND user_id = ?",
    [recordingId, userId],
  );
  const [row] = await dbQuery<{ likes: number }>(
    "SELECT COUNT(*) AS likes FROM recording_likes WHERE recording_id = ?",
    [recordingId],
  );
  return { count: Number(row.likes), mine: liked };
}
