// The branding each account starts new projects with: SERVER ONLY.

import type { Branding } from "@/lib/branding/branding";
import { dbExecute, dbQuery } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";

// Mirrors lib/db/schema.sql.
const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS brand_kits (
  user_id    BIGINT UNSIGNED NOT NULL,
  data_json  MEDIUMTEXT      NOT NULL,
  updated_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_brand_kit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

export async function readBrandKit(userId: number): Promise<Branding | null> {
  await ensureTable(CREATE_TABLE);
  const [row] = await dbQuery<{ data_json: string }>("SELECT data_json FROM brand_kits WHERE user_id = ?", [userId]);
  return row ? (JSON.parse(row.data_json) as Branding) : null;
}

export async function saveBrandKit(userId: number, branding: Branding): Promise<void> {
  await ensureTable(CREATE_TABLE);
  await dbExecute(
    "INSERT INTO brand_kits (user_id, data_json) VALUES (?, ?) ON DUPLICATE KEY UPDATE data_json = VALUES(data_json)",
    [userId, JSON.stringify(branding)],
  );
}
