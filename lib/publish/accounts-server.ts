// Saved social accounts: SERVER ONLY.

import type { RowDataPacket } from "mysql2/promise";
import type { SessionUser } from "@/lib/community/types";
import { dbExecute, dbQuery, isDbConfigured, withTransaction } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";
import { lockUser } from "@/lib/db/lock-user";
import { PLANS } from "@/lib/plans/plans";
import { accountStatuses, type AccountStatus, type Platform, type PlatformAccounts } from "@/lib/publish/accounts";
import { canEncryptTokens, decryptTokens, encryptTokens } from "@/lib/publish/account-tokens";

// Mirrors lib/db/schema.sql.
const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS social_accounts (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      BIGINT UNSIGNED NOT NULL,
  platform     ENUM('youtube','instagram') NOT NULL,
  external_id  VARCHAR(64)     CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  display_name VARCHAR(255)    NOT NULL,
  picture_url  VARCHAR(1000)   NULL DEFAULT NULL,
  tokens       TEXT            CHARACTER SET ascii NOT NULL,
  key_version  TINYINT UNSIGNED NOT NULL,
  scopes       VARCHAR(500)    CHARACTER SET ascii NOT NULL,
  expires_at   DATETIME        NULL DEFAULT NULL,
  created_at   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_social_account (user_id, platform, external_id),
  CONSTRAINT fk_social_account_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

type Owner = Pick<SessionUser, "id" | "plan">;

export interface NewAccount {
  platform: Platform;
  externalId: string;
  name: string;
  picture: string | null;
  tokens: unknown;
  scopes: readonly string[];
  /** When the connection stops working. Null while it has no end. */
  expiresAt: Date | null;
}

export interface StoredAccount {
  id: string;
  externalId: string;
  name: string;
  picture: string | null;
  expiresAt: Date | null;
  status: AccountStatus;
}

interface AccountRow {
  id: number;
  external_id: string;
  display_name: string;
  picture_url: string | null;
  expires_at: Date | null;
}

/** Whether this server can save accounts. Without it, connections last only in the browser. */
export function canSaveAccounts(): boolean {
  return isDbConfigured() && canEncryptTokens();
}

export function accountLimit({ plan }: Pick<Owner, "plan">): number {
  return PLANS[plan].accountsPerPlatform;
}

function tokenOwner(userId: number, platform: Platform, externalId: string): string {
  return `${userId}:${platform}:${externalId}`;
}

/** A user's accounts on a platform, oldest first. */
export async function savedAccounts(user: Owner, platform: Platform): Promise<StoredAccount[]> {
  await ensureTable(CREATE_TABLE);
  const rows = await dbQuery<AccountRow>(
    `SELECT id, external_id, display_name, picture_url, expires_at FROM social_accounts
      WHERE user_id = ? AND platform = ? ORDER BY id`,
    [user.id, platform],
  );
  const statuses = accountStatuses(
    rows.map((row) => row.expires_at),
    accountLimit(user),
  );
  return rows.map((row, index) => ({
    id: String(row.id),
    externalId: row.external_id,
    name: row.display_name,
    picture: row.picture_url,
    expiresAt: row.expires_at,
    status: statuses[index],
  }));
}

/** The same accounts as the browser may see them. */
export async function listAccounts(user: Owner, platform: Platform): Promise<PlatformAccounts> {
  const accounts = await savedAccounts(user, platform);
  return {
    accounts: accounts.map(({ id, name, picture, status }) => ({ id, name, picture, status })),
    limit: accountLimit(user),
  };
}

/** The chosen account when it can be used now, or the oldest one that can when none was chosen. */
export async function usableAccount(user: Owner, platform: Platform, id: string | null): Promise<StoredAccount | null> {
  const ready = (await savedAccounts(user, platform)).filter(({ status }) => status === "ready");
  return (id === null ? ready[0] : ready.find((account) => account.id === id)) ?? null;
}

/**
 * Save a connection, replacing the tokens of an account saved before. False when
 * it is a new account and the plan has no room for it.
 */
export async function saveAccount(user: Owner, account: NewAccount, limit = accountLimit(user)): Promise<boolean> {
  await ensureTable(CREATE_TABLE);
  const { platform, externalId, name, picture, scopes, expiresAt } = account;
  const { tokens, keyVersion } = encryptTokens(account.tokens, tokenOwner(user.id, platform, externalId));
  return withTransaction(async (conn) => {
    await lockUser(conn, user.id);
    const [saved] = await conn.execute<RowDataPacket[]>(
      "SELECT external_id FROM social_accounts WHERE user_id = ? AND platform = ?",
      [user.id, platform],
    );
    const isNew = !saved.some((row) => row.external_id === externalId);
    if (isNew && saved.length >= limit) return false;
    await conn.execute(
      `INSERT INTO social_accounts
         (user_id, platform, external_id, display_name, picture_url, tokens, key_version, scopes, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), picture_url = VALUES(picture_url),
         tokens = VALUES(tokens), key_version = VALUES(key_version), scopes = VALUES(scopes),
         expires_at = VALUES(expires_at)`,
      [user.id, platform, externalId, name, picture, tokens, keyVersion, scopes.join(" "), expiresAt],
    );
    return true;
  });
}

/** An account's decrypted tokens, or null when it isn't this user's or can't be opened. */
export async function accountTokens<T>(userId: number, platform: Platform, id: string): Promise<T | null> {
  await ensureTable(CREATE_TABLE);
  const [row] = await dbQuery<{ external_id: string; tokens: string; key_version: number }>(
    "SELECT external_id, tokens, key_version FROM social_accounts WHERE id = ? AND user_id = ? AND platform = ?",
    [id, userId, platform],
  );
  if (!row) return null;
  return decryptTokens<T>(
    { tokens: row.tokens, keyVersion: row.key_version },
    tokenOwner(userId, platform, row.external_id),
  );
}

/** Mark an account the platform no longer accepts, so the user is asked to connect it again. */
export async function markExpired(userId: number, id: string): Promise<void> {
  await dbExecute("UPDATE social_accounts SET expires_at = UTC_TIMESTAMP() WHERE id = ? AND user_id = ?", [id, userId]);
}

export async function deleteAccount(userId: number, platform: Platform, id: string): Promise<void> {
  await ensureTable(CREATE_TABLE);
  await dbExecute("DELETE FROM social_accounts WHERE id = ? AND user_id = ? AND platform = ?", [id, userId, platform]);
}
