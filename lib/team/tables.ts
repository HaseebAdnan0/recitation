// Tables behind teams: SERVER ONLY. Apart from lib/team/server.ts because plans need them too.

import { ensureTable } from "@/lib/db/ensure-table";

// Both mirror lib/db/schema.sql.
const CREATE_MEMBERS = `CREATE TABLE IF NOT EXISTS team_members (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  owner_id   BIGINT UNSIGNED NOT NULL,
  email      VARCHAR(255)    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  member_id  BIGINT UNSIGNED NULL DEFAULT NULL,
  created_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_team_email (owner_id, email),
  UNIQUE KEY uq_team_member (member_id),
  KEY idx_team_invited (email),
  CONSTRAINT fk_team_owner  FOREIGN KEY (owner_id)  REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_team_member FOREIGN KEY (member_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const CREATE_INVITE_EMAILS = `CREATE TABLE IF NOT EXISTS team_invite_emails (
  id       BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  owner_id BIGINT UNSIGNED NOT NULL,
  email    VARCHAR(255)    CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  sent_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_invite_owner (owner_id, sent_at),
  KEY idx_invite_email (email, sent_at),
  CONSTRAINT fk_invite_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

export async function ensureTeamTables(): Promise<void> {
  await ensureTable(CREATE_MEMBERS);
  await ensureTable(CREATE_INVITE_EMAILS);
}
