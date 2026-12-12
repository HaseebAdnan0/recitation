// Saved Studio projects: SERVER ONLY.

import type { PoolConnection } from "mysql2/promise";
import { dbExecute, dbQuery } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";
import type { ProjectSummary } from "@/lib/projects/types";
import { sha256 } from "@/lib/sha256";
import { ensureTeamTables } from "@/lib/team/tables";

// Both mirror lib/db/schema.sql.
const CREATE_PROJECTS = `CREATE TABLE IF NOT EXISTS studio_projects (
  id         CHAR(36)        CHARACTER SET ascii NOT NULL,
  user_id    BIGINT UNSIGNED NOT NULL,
  title      VARCHAR(160)    NOT NULL,
  data_json  MEDIUMTEXT      NOT NULL,
  updated_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_project_user (user_id, updated_at),
  CONSTRAINT fk_project_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const CREATE_SHARES = `CREATE TABLE IF NOT EXISTS project_shares (
  project_id    CHAR(36)        CHARACTER SET ascii NOT NULL,
  team_owner_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (project_id),
  KEY idx_share_team (team_owner_id),
  CONSTRAINT fk_share_project FOREIGN KEY (project_id)    REFERENCES studio_projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_share_team    FOREIGN KEY (team_owner_id) REFERENCES users(id)           ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const MAX_LISTED = 100;
const NO_TEAM = 0;

export async function ensureProjectTables(): Promise<void> {
  await ensureTeamTables();
  await ensureTable(CREATE_PROJECTS);
  await ensureTable(CREATE_SHARES);
}

/** Who is asking, and the team they work in. */
export interface ProjectUser {
  id: number;
  teamOwnerId: number | null;
}

// A share only counts while the project's owner is still in that team.
const SHARE_HOLDS = `(p.user_id = sh.team_owner_id OR EXISTS (
  SELECT 1 FROM team_members m WHERE m.member_id = p.user_id AND m.owner_id = sh.team_owner_id
))`;

/** True for projects `p` the user may open and edit. Takes `accessParams`. */
const MAY_EDIT = `(p.user_id = ? OR EXISTS (
  SELECT 1 FROM project_shares sh WHERE sh.project_id = p.id AND sh.team_owner_id = ? AND ${SHARE_HOLDS}
))`;

const accessParams = (user: ProjectUser) => [user.id, user.teamOwnerId ?? NO_TEAM];

interface ListedRow {
  id: string;
  title: string;
  updated_at: Date;
  shared: number;
  owner_email: string | null;
}

/** The user's own projects and those teammates share with them, newest first. */
export async function listProjects(user: ProjectUser): Promise<ProjectSummary[]> {
  await ensureProjectTables();
  const [own, teammates] = await Promise.all([
    dbQuery<ListedRow>(
      `SELECT p.id, p.title, p.updated_at, sh.project_id IS NOT NULL AS shared, NULL AS owner_email
         FROM studio_projects p
         LEFT JOIN project_shares sh ON sh.project_id = p.id AND sh.team_owner_id = ?
        WHERE p.user_id = ? ORDER BY p.updated_at DESC LIMIT ${MAX_LISTED}`,
      [user.teamOwnerId ?? NO_TEAM, user.id],
    ),
    user.teamOwnerId === null
      ? []
      : dbQuery<ListedRow>(
          `SELECT p.id, p.title, p.updated_at, 1 AS shared, u.email AS owner_email
             FROM project_shares sh
             JOIN studio_projects p ON p.id = sh.project_id
             JOIN users u ON u.id = p.user_id
            WHERE sh.team_owner_id = ? AND p.user_id <> ? AND ${SHARE_HOLDS}
            ORDER BY p.updated_at DESC LIMIT ${MAX_LISTED}`,
          [user.teamOwnerId, user.id],
        ),
  ]);
  return [...own, ...teammates]
    .map((row) => ({
      id: row.id,
      title: row.title,
      updatedAt: new Date(row.updated_at).toISOString(),
      isShared: Boolean(row.shared),
      ownerEmail: row.owner_email,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export interface StoredProject {
  json: string;
  /** Changes with the content. Saving needs the latest one. */
  revision: string;
  isShared: boolean;
}

/** A project, or null when there is none that this user may open. */
export async function readProject(id: string, user: ProjectUser): Promise<StoredProject | null> {
  await ensureProjectTables();
  const [row] = await dbQuery<{ data_json: string; shared: number }>(
    `SELECT p.data_json, EXISTS (SELECT 1 FROM project_shares s WHERE s.project_id = p.id) AS shared
       FROM studio_projects p WHERE p.id = ? AND ${MAY_EDIT} LIMIT 1`,
    [id, ...accessParams(user)],
  );
  return row ? { json: row.data_json, revision: sha256(row.data_json), isShared: Boolean(row.shared) } : null;
}

export type SaveOutcome = { status: "saved"; revision: string } | { status: "stale" } | { status: "not-found" };

/**
 * Save over the revision the user last had, or create the project when they had
 * none. "stale" means someone saved in between.
 */
export async function saveProject(
  id: string,
  user: ProjectUser,
  { title, json, baseRevision }: { title: string; json: string; baseRevision: string | null },
): Promise<SaveOutcome> {
  await ensureProjectTables();
  const saved: SaveOutcome = { status: "saved", revision: sha256(json) };
  const { affectedRows } =
    baseRevision === null
      ? await dbExecute("INSERT IGNORE INTO studio_projects (id, user_id, title, data_json) VALUES (?, ?, ?, ?)", [
          id,
          user.id,
          title,
          json,
        ])
      : await dbExecute(
          `UPDATE studio_projects p SET p.title = ?, p.data_json = ?
            WHERE p.id = ? AND SHA2(p.data_json, 256) = ? AND ${MAY_EDIT}`,
          [title, json, id, baseRevision, ...accessParams(user)],
        );
  if (affectedRows > 0) return saved;

  const current = await readProject(id, user);
  if (!current) return { status: "not-found" };
  // The same content again, as when the reply to an earlier save got lost.
  return current.revision === saved.revision ? saved : { status: "stale" };
}

/** False when the user owns no such project. Teammates can't delete. */
export async function deleteProject(id: string, userId: number): Promise<boolean> {
  await ensureProjectTables();
  const { affectedRows } = await dbExecute("DELETE FROM studio_projects WHERE id = ? AND user_id = ?", [id, userId]);
  return affectedRows > 0;
}

/** Let a team open and edit a project. False when the user owns no such project. */
export async function shareProject(id: string, userId: number, teamOwnerId: number): Promise<boolean> {
  await ensureProjectTables();
  const [project] = await dbQuery("SELECT id FROM studio_projects WHERE id = ? AND user_id = ?", [id, userId]);
  if (!project) return false;
  await dbExecute(
    "INSERT INTO project_shares (project_id, team_owner_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE team_owner_id = ?",
    [id, teamOwnerId, teamOwnerId],
  );
  return true;
}

export async function unshareProject(id: string, userId: number): Promise<void> {
  await ensureProjectTables();
  await dbExecute(
    "DELETE sh FROM project_shares sh JOIN studio_projects p ON p.id = sh.project_id WHERE sh.project_id = ? AND p.user_id = ?",
    [id, userId],
  );
}

/** Stop sharing someone's projects with a team they are leaving. */
export async function unshareProjectsOf(conn: PoolConnection, userId: number, teamOwnerId: number): Promise<void> {
  await conn.execute(
    "DELETE sh FROM project_shares sh JOIN studio_projects p ON p.id = sh.project_id WHERE p.user_id = ? AND sh.team_owner_id = ?",
    [userId, teamOwnerId],
  );
}
