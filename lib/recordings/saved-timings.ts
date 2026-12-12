// Ayah and word times already found in library recordings: SERVER ONLY.

import { gunzipSync, gzipSync } from "node:zlib";
import { dbExecute, dbQuery, isDbConfigured } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";
import type { AlignmentResult } from "@/lib/types";

// Mirrors lib/db/schema.sql.
const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS recording_timings (
  recording_id VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  duration_ms  INT UNSIGNED NOT NULL,
  result       MEDIUMBLOB   NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (recording_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

export interface FoundTimings {
  durationMs: number;
  /** Null when no ayahs were heard. */
  result: AlignmentResult | null;
}

export async function savedTimings(recordingId: string): Promise<FoundTimings | null> {
  if (!isDbConfigured()) return null;
  await ensureTable(CREATE_TABLE);
  const [row] = await dbQuery<{ duration_ms: number; result: Buffer | null }>(
    "SELECT duration_ms, result FROM recording_timings WHERE recording_id = ?",
    [recordingId],
  );
  if (!row) return null;
  const result = row.result && (JSON.parse(gunzipSync(row.result).toString("utf8")) as AlignmentResult);
  return { durationMs: row.duration_ms, result };
}

export async function saveTimings(recordingId: string, { durationMs, result }: FoundTimings): Promise<void> {
  if (!isDbConfigured()) return;
  await ensureTable(CREATE_TABLE);
  await dbExecute("INSERT IGNORE INTO recording_timings (recording_id, duration_ms, result) VALUES (?, ?, ?)", [
    recordingId,
    durationMs,
    result && gzipSync(JSON.stringify(result)),
  ]);
}
