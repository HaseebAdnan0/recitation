// Review links: a video anyone with the link can watch, comment on and approve. SERVER ONLY.

import { randomBytes, randomUUID } from "node:crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { dbExecute, dbQuery, isDbConfigured, withTransaction } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";
import { lockUser } from "@/lib/db/lock-user";
import {
  REVIEW_DAYS,
  REVIEW_MAX_BYTES,
  type CommentInput,
  type OwnReview,
  type PublicReview,
  type ReviewComment,
} from "@/lib/review/types";
import { sha256 } from "@/lib/sha256";
import {
  deleteObject,
  deleteObjectsOlderThan,
  isR2Configured,
  objectSize,
  presignUpload,
  presignVideo,
} from "@/lib/storage/r2";

// Both mirror lib/db/schema.sql.
const CREATE_LINKS = `CREATE TABLE IF NOT EXISTS review_links (
  id          CHAR(36)        CHARACTER SET ascii NOT NULL,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64)        CHARACTER SET ascii NULL DEFAULT NULL,
  title       VARCHAR(160)    NOT NULL,
  video_key   VARCHAR(255)    NOT NULL,
  approved_by VARCHAR(80)     NULL DEFAULT NULL,
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at  DATETIME        NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_review_token (token_hash),
  KEY idx_review_user (user_id, created_at),
  KEY idx_review_expiry (expires_at),
  CONSTRAINT fk_review_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const CREATE_COMMENTS = `CREATE TABLE IF NOT EXISTS review_comments (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  link_id    CHAR(36)        CHARACTER SET ascii NOT NULL,
  author     VARCHAR(80)     NOT NULL,
  body       VARCHAR(1000)   NOT NULL,
  at_ms      INT UNSIGNED    NOT NULL,
  created_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_review_comment (link_id, at_ms),
  CONSTRAINT fk_review_comment FOREIGN KEY (link_id) REFERENCES review_links(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const VIDEO_PREFIX = "reviews/";
const UPLOAD_TTL_SEC = 60 * 60;
/** Longer than the upload address lasts, for an upload that starts late on a slow connection. */
const PENDING_HOURS = 6;
const VIDEO_URL_TTL_SEC = 6 * 60 * 60;
const MAX_LIVE_LINKS = 20;
const MAX_COMMENTS = 200;
const MAX_COMMENTS_PER_MINUTE = 10;
const HOUR_MS = 60 * 60 * 1000;
/** A day past expiry, so this only catches files whose row is gone. */
const ORPHAN_AFTER_MS = (REVIEW_DAYS + 1) * 24 * HOUR_MS;

export async function ensureReviewTables(): Promise<void> {
  await ensureTable(CREATE_LINKS);
  await ensureTable(CREATE_COMMENTS);
}

interface LinkRow {
  id: string;
  title: string;
  video_key: string;
  approved_by: string | null;
  expires_at: Date;
}

interface CommentRow {
  id: number;
  link_id: string;
  author: string;
  body: string;
  at_ms: number;
}

const toComment = ({ id, author, body, at_ms }: CommentRow): ReviewComment => ({ id, author, text: body, atMs: at_ms });

/** Start a review link. Null when the user already has as many as they may. */
export async function startReview(
  userId: number,
  { title, bytes }: { title: string; bytes: number },
): Promise<{ id: string; putUrl: string } | null> {
  await ensureReviewTables();
  const id = randomUUID();
  const key = `${VIDEO_PREFIX}${userId}/${randomUUID()}.mp4`;
  const added = await withTransaction(async (conn) => {
    await lockUser(conn, userId);
    const [[live]] = await conn.execute<RowDataPacket[]>(
      "SELECT COUNT(*) AS links FROM review_links WHERE user_id = ? AND expires_at > UTC_TIMESTAMP()",
      [userId],
    );
    if (Number(live.links) >= MAX_LIVE_LINKS) return false;
    await conn.execute(
      `INSERT INTO review_links (id, user_id, title, video_key, expires_at)
       VALUES (?, ?, ?, ?, UTC_TIMESTAMP() + INTERVAL ${PENDING_HOURS} HOUR)`,
      [id, userId, title, key],
    );
    return true;
  });
  return added ? { id, putUrl: await presignUpload(key, "video/mp4", UPLOAD_TTL_SEC, bytes) } : null;
}

export type IssueOutcome = { status: "issued"; token: string } | { status: "not-found" | "not-uploaded" };

/**
 * A new secret for a review link, replacing any earlier one. Only its hash is
 * kept, so this is the one time it can be shown.
 */
export async function issueReviewToken(userId: number, id: string): Promise<IssueOutcome> {
  await ensureReviewTables();
  const [link] = await dbQuery<LinkRow>(
    "SELECT video_key FROM review_links WHERE id = ? AND user_id = ? AND expires_at > UTC_TIMESTAMP()",
    [id, userId],
  );
  if (!link) return { status: "not-found" };
  const bytes = await objectSize(link.video_key);
  if (bytes === null || bytes > REVIEW_MAX_BYTES) return { status: "not-uploaded" };

  const token = randomBytes(32).toString("base64url");
  const { affectedRows } = await dbExecute(
    // The days count from the first secret. MySQL assigns in order, so expires_at sees the old token_hash.
    `UPDATE review_links
        SET expires_at = IF(token_hash IS NULL, UTC_TIMESTAMP() + INTERVAL ${REVIEW_DAYS} DAY, expires_at),
            token_hash = ?
      WHERE id = ? AND user_id = ? AND expires_at > UTC_TIMESTAMP()`,
    [sha256(token), id, userId],
  );
  return affectedRows === 1 ? { status: "issued", token } : { status: "not-found" };
}

/** The user's own links that still work, newest first. */
export async function ownReviews(userId: number): Promise<OwnReview[]> {
  await ensureReviewTables();
  const live = "r.user_id = ? AND r.token_hash IS NOT NULL AND r.expires_at > UTC_TIMESTAMP()";
  const [links, comments] = await Promise.all([
    dbQuery<LinkRow>(
      `SELECT r.id, r.title, r.approved_by, r.expires_at FROM review_links r WHERE ${live} ORDER BY r.created_at DESC`,
      [userId],
    ),
    dbQuery<CommentRow>(
      `SELECT c.id, c.link_id, c.author, c.body, c.at_ms FROM review_links r
         JOIN review_comments c ON c.link_id = r.id WHERE ${live} ORDER BY c.at_ms, c.id`,
      [userId],
    ),
  ]);
  return links.map((link) => ({
    id: link.id,
    title: link.title,
    approvedBy: link.approved_by,
    expiresAt: link.expires_at.toISOString(),
    comments: comments.filter(({ link_id }) => link_id === link.id).map(toComment),
  }));
}

/** Addresses to play a user's uploaded review videos that still last, by review id. */
export async function reviewVideoUrls(userId: number): Promise<Map<string, string>> {
  if (!isR2Configured()) return new Map();
  await ensureReviewTables();
  const links = await dbQuery<LinkRow>(
    `SELECT id, video_key, expires_at FROM review_links
      WHERE user_id = ? AND token_hash IS NOT NULL AND expires_at > UTC_TIMESTAMP()`,
    [userId],
  );
  return new Map(await Promise.all(links.map(async (link) => [link.id, await playableUrl(link)] as const)));
}

/** Plays for a few hours, and never after the link ends. */
function playableUrl({ video_key, expires_at }: Pick<LinkRow, "video_key" | "expires_at">): Promise<string> {
  const secondsLeft = Math.ceil((expires_at.getTime() - Date.now()) / 1000);
  return presignVideo(video_key, Math.max(1, Math.min(VIDEO_URL_TTL_SEC, secondsLeft)));
}

/** Stop a link working and delete its video. False when the user has no such link. */
export async function deleteReview(userId: number, id: string): Promise<boolean> {
  await ensureReviewTables();
  const { affectedRows } = await dbExecute(
    "UPDATE review_links SET expires_at = UTC_TIMESTAMP(), token_hash = NULL WHERE id = ? AND user_id = ?",
    [id, userId],
  );
  if (affectedRows === 0) return false;
  const [link] = await dbQuery<LinkRow>("SELECT id, video_key FROM review_links WHERE id = ?", [id]);
  if (link) await removeVideo(link);
  return true;
}

/** Delete the video, then its row. The row stays when that fails, for the next sweep to try again. */
async function removeVideo({ id, video_key }: Pick<LinkRow, "id" | "video_key">): Promise<void> {
  try {
    await deleteObject(video_key);
    await dbExecute("DELETE FROM review_links WHERE id = ?", [id]);
  } catch (err) {
    console.error("Deleting a review video failed:", err);
  }
}

/** Delete the videos, links and comments of reviews that have ended. */
export async function deleteExpiredReviews(): Promise<void> {
  if (!isDbConfigured() || !isR2Configured()) return;
  await ensureReviewTables();
  const expired = await dbQuery<LinkRow>("SELECT id, video_key FROM review_links WHERE expires_at <= UTC_TIMESTAMP()");
  for (const link of expired) await removeVideo(link);
  await deleteObjectsOlderThan(VIDEO_PREFIX, new Date(Date.now() - ORPHAN_AFTER_MS));
}

// ── For anyone with the link ───────────────────────────────────────────────

const OPEN_LINK = "token_hash = ? AND expires_at > UTC_TIMESTAMP()";

export async function readReview(token: string): Promise<PublicReview | null> {
  await ensureReviewTables();
  const [link] = await dbQuery<LinkRow>(
    `SELECT id, title, video_key, approved_by, expires_at FROM review_links WHERE ${OPEN_LINK}`,
    [sha256(token)],
  );
  if (!link) return null;
  const [videoUrl, comments] = await Promise.all([
    playableUrl(link),
    dbQuery<CommentRow>("SELECT id, author, body, at_ms FROM review_comments WHERE link_id = ? ORDER BY at_ms, id", [
      link.id,
    ]),
  ]);
  return {
    title: link.title,
    videoUrl,
    approvedBy: link.approved_by,
    expiresAt: link.expires_at.toISOString(),
    comments: comments.map(toComment),
  };
}

export type CommentOutcome = { status: "added"; comment: ReviewComment } | { status: "not-found" | "too-fast" | "full" };

export async function addReviewComment(token: string, input: CommentInput): Promise<CommentOutcome> {
  await ensureReviewTables();
  return withTransaction(async (conn) => {
    // Locking the link makes comments on it wait for each other, so the limits hold.
    const [[link]] = await conn.execute<RowDataPacket[]>(`SELECT id FROM review_links WHERE ${OPEN_LINK} FOR UPDATE`, [
      sha256(token),
    ]);
    if (!link) return { status: "not-found" };
    const [[counts]] = await conn.execute<RowDataPacket[]>(
      `SELECT COUNT(*) AS total, COALESCE(SUM(created_at > NOW() - INTERVAL 1 MINUTE), 0) AS recent
         FROM review_comments WHERE link_id = ?`,
      [link.id],
    );
    if (Number(counts.total) >= MAX_COMMENTS) return { status: "full" };
    if (Number(counts.recent) >= MAX_COMMENTS_PER_MINUTE) return { status: "too-fast" };
    const [{ insertId }] = await conn.execute<ResultSetHeader>(
      "INSERT INTO review_comments (link_id, author, body, at_ms) VALUES (?, ?, ?, ?)",
      [link.id, input.author, input.text, input.atMs],
    );
    return { status: "added", comment: { id: insertId, ...input } };
  });
}

/** Mark the video approved. The first approval stays. False when the link doesn't work. */
export async function approveReview(token: string, author: string): Promise<boolean> {
  await ensureReviewTables();
  const { affectedRows } = await dbExecute(
    `UPDATE review_links SET approved_by = COALESCE(approved_by, ?) WHERE ${OPEN_LINK}`,
    [author, sha256(token)],
  );
  return affectedRows === 1;
}
