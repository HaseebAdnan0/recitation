// Saved Studio projects: SERVER ONLY.

import { dbExecute, dbQuery } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";
import type { ProjectSummary } from "@/lib/projects/types";

// Mirrors lib/db/schema.sql.
const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS studio_projects (
  id         CHAR(36)        CHARACTER SET ascii NOT NULL,
  user_id    BIGINT UNSIGNED NOT NULL,
  title      VARCHAR(160)    NOT NULL,
  data_json  MEDIUMTEXT      NOT NULL,
  updated_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_project_user (user_id, updated_at),
  CONSTRAINT fk_project_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const MAX_LISTED = 100;

export async function listProjects(userId: number): Promise<ProjectSummary[]> {
  await ensureTable(CREATE_TABLE);
  const rows = await dbQuery<{ id: string; title: string; updated_at: Date }>(
    `SELECT id, title, updated_at FROM studio_projects WHERE user_id = ? ORDER BY updated_at DESC LIMIT ${MAX_LISTED}`,
    [userId],
  );
  return rows.map((r) => ({ id: r.id, title: r.title, updatedAt: new Date(r.updated_at).toISOString() }));
}

/** A project's stored JSON, or null when this user has no such project. */
export async function readProject(id: string, userId: number): Promise<string | null> {
  await ensureTable(CREATE_TABLE);
  const [row] = await dbQuery<{ data_json: string }>(
    "SELECT data_json FROM studio_projects WHERE id = ? AND user_id = ? LIMIT 1",
    [id, userId],
  );
  return row?.data_json ?? null;
}

/** Create or update a project. False when the id belongs to someone else. */
export async function saveProject(id: string, userId: number, title: string, json: string): Promise<boolean> {
  await ensureTable(CREATE_TABLE);
  await dbExecute(
    `INSERT INTO studio_projects (id, user_id, title, data_json) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       title = IF(user_id = VALUES(user_id), VALUES(title), title),
       data_json = IF(user_id = VALUES(user_id), VALUES(data_json), data_json)`,
    [id, userId, title, json],
  );
  const [row] = await dbQuery<{ user_id: number }>("SELECT user_id FROM studio_projects WHERE id = ? LIMIT 1", [id]);
  return Number(row?.user_id) === Number(userId);
}

export async function deleteProject(id: string, userId: number): Promise<void> {
  await ensureTable(CREATE_TABLE);
  await dbExecute("DELETE FROM studio_projects WHERE id = ? AND user_id = ?", [id, userId]);
}
