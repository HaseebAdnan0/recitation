// ─────────────────────────────────────────────────────────────────────────
// Passwordless (magic-link) auth + server-side sessions — SERVER ONLY.
//
// Flow: POST /api/auth/request emails a one-time link carrying a random token.
// GET /api/auth/callback consumes it, upserts the user, and issues a session
// cookie (httpOnly). Only the sha256 of tokens/session secrets is stored, so a
// DB leak can't be replayed.
//
// Never import this from a Client Component (pulls in node:crypto + the DB).
// ─────────────────────────────────────────────────────────────────────────

import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { dbQuery, dbExecute } from "@/lib/db/client";
import type { SessionUser, UserRole } from "@/lib/community/types";
import { planOf } from "@/lib/plans/server";

const SESSION_COOKIE = "qs_session";
/** Session lifetime (30 days). */
const SESSION_TTL_SEC = 60 * 60 * 24 * 30;
/** Magic-link token lifetime (15 minutes). */
const TOKEN_TTL_MS = 15 * 60 * 1000;
/** Max sign-in requests per email per minute. */
const REQUESTS_PER_MINUTE = 5;

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Emails listed in ADMIN_EMAILS (comma-separated) get the admin role. */
export function isAdminEmail(email: string): boolean {
  const list = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

// ── Magic-link tokens ──────────────────────────────────────────────────────

/** How many tokens were requested for this email in the last minute. */
export async function recentTokenCount(email: string): Promise<number> {
  const rows = await dbQuery<{ c: number }>(
    "SELECT COUNT(*) AS c FROM auth_tokens WHERE email = ? AND created_at > (NOW() - INTERVAL 1 MINUTE)",
    [email.toLowerCase()],
  );
  return rows[0]?.c ?? 0;
}

export function isRateLimited(count: number): boolean {
  return count >= REQUESTS_PER_MINUTE;
}

/** Create a single-use token for `email` and return the raw value for the link. */
export async function createMagicToken(email: string): Promise<string> {
  const raw = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + TOKEN_TTL_MS);
  await dbExecute(
    "INSERT INTO auth_tokens (email, token_hash, expires_at) VALUES (?, ?, ?)",
    [email.toLowerCase(), sha256(raw), expires],
  );
  return raw;
}

interface AuthTokenRow {
  id: number;
  email: string;
  expires_at: Date;
  consumed_at: Date | null;
}

/**
 * Validate + atomically consume a token. Returns the associated email, or null
 * when the token is unknown, expired, or already used.
 */
export async function consumeMagicToken(raw: string): Promise<string | null> {
  const rows = await dbQuery<AuthTokenRow>(
    "SELECT id, email, expires_at, consumed_at FROM auth_tokens WHERE token_hash = ? LIMIT 1",
    [sha256(raw)],
  );
  const row = rows[0];
  if (!row || row.consumed_at) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  // Conditional update guards against a double-click race consuming twice.
  const res = await dbExecute(
    "UPDATE auth_tokens SET consumed_at = NOW() WHERE id = ? AND consumed_at IS NULL",
    [row.id],
  );
  return res.affectedRows === 1 ? row.email : null;
}

// ── Users ───────────────────────────────────────────────────────────────────

/** Create the user if new, keep the admin role in sync, return the user id. */
export async function upsertUser(email: string): Promise<number> {
  const normalized = email.toLowerCase();
  const role: UserRole = isAdminEmail(normalized) ? "admin" : "user";
  await dbExecute(
    "INSERT INTO users (email, role) VALUES (?, ?) ON DUPLICATE KEY UPDATE email = email",
    [normalized, role],
  );
  const rows = await dbQuery<{ id: number; role: UserRole }>(
    "SELECT id, role FROM users WHERE email = ? LIMIT 1",
    [normalized],
  );
  const user = rows[0];
  if (user.role !== role) {
    await dbExecute("UPDATE users SET role = ? WHERE id = ?", [role, user.id]);
  }
  return user.id;
}

// ── Sessions ─────────────────────────────────────────────────────────────────

export function sessionCookieName(): string {
  return SESSION_COOKIE;
}

export function sessionCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

/** Insert a session row and return the cookie secret + lifetime. */
export async function issueSession(
  userId: number,
): Promise<{ value: string; maxAge: number }> {
  const value = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_TTL_SEC * 1000);
  await dbExecute(
    "INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)",
    [sha256(value), userId, expires],
  );
  return { value, maxAge: SESSION_TTL_SEC };
}

/** Delete the session row for a raw cookie value (sign out). */
export async function revokeSessionValue(value: string): Promise<void> {
  await dbExecute("DELETE FROM sessions WHERE id = ?", [sha256(value)]);
}

interface SessionUserRow {
  id: number;
  email: string;
  display_name: string | null;
  role: UserRole;
  expires_at: Date;
}

/**
 * Resolve the current request's session to a user, or null. Reads the cookie
 * via next/headers, so it works in route handlers and Server Components.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const value = store.get(SESSION_COOKIE)?.value;
  if (!value) return null;
  const id = sha256(value);
  const rows = await dbQuery<SessionUserRow>(
    `SELECT u.id, u.email, u.display_name, u.role, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.id = ? LIMIT 1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await dbExecute("DELETE FROM sessions WHERE id = ?", [id]);
    return null;
  }
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    plan: await planOf(row.id),
  };
}
