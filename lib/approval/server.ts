// Client approval: a link to approve a month of planned videos. SERVER ONLY.

import { randomBytes, randomUUID } from "node:crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import {
  APPROVAL_DAYS,
  type ApprovalItem,
  type ClientDecision,
  type Decision,
  type DecisionInput,
  type NewApproval,
  type OwnApproval,
  type PublicApproval,
} from "@/lib/approval/types";
import { ensurePlanItems, listPlanItems } from "@/lib/content-plan/plan-items";
import type { PlanItem } from "@/lib/content-plan/types";
import { dbExecute, dbQuery, isDbConfigured, withTransaction } from "@/lib/db/client";
import { ensureTable } from "@/lib/db/ensure-table";
import { lockUser } from "@/lib/db/lock-user";
import { planAllows } from "@/lib/plans/plans";
import { planOf } from "@/lib/plans/server";
import { ensureReviewTables, reviewVideoUrls } from "@/lib/review/server";
import { sha256 } from "@/lib/sha256";

// All three mirror lib/db/schema.sql.
const CREATE_LINKS = `CREATE TABLE IF NOT EXISTS approval_links (
  id         CHAR(36)        CHARACTER SET ascii NOT NULL,
  user_id    BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64)        CHARACTER SET ascii NOT NULL,
  title      VARCHAR(80)     NOT NULL,
  starts_at  DATETIME        NOT NULL,
  ends_at    DATETIME        NOT NULL,
  created_at TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME        NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_approval_token (token_hash),
  KEY idx_approval_user (user_id, created_at),
  KEY idx_approval_expiry (expires_at),
  CONSTRAINT fk_approval_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const CREATE_DECISIONS = `CREATE TABLE IF NOT EXISTS approval_decisions (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  link_id      CHAR(36)        CHARACTER SET ascii NOT NULL,
  plan_item_id CHAR(36)        CHARACTER SET ascii NOT NULL,
  author       VARCHAR(80)     NOT NULL,
  decision     ENUM('approved','changes') NOT NULL,
  comment      VARCHAR(1000)   NOT NULL,
  created_at   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_decision_link (link_id, id),
  KEY idx_decision_item (plan_item_id),
  CONSTRAINT fk_decision_link FOREIGN KEY (link_id)      REFERENCES approval_links(id) ON DELETE CASCADE,
  CONSTRAINT fk_decision_item FOREIGN KEY (plan_item_id) REFERENCES plan_items(id)     ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const CREATE_ITEM_VIDEOS = `CREATE TABLE IF NOT EXISTS plan_item_reviews (
  plan_item_id CHAR(36) CHARACTER SET ascii NOT NULL,
  review_id    CHAR(36) CHARACTER SET ascii NOT NULL,
  PRIMARY KEY (plan_item_id),
  KEY idx_item_review (review_id),
  CONSTRAINT fk_item_review_item   FOREIGN KEY (plan_item_id) REFERENCES plan_items(id)   ON DELETE CASCADE,
  CONSTRAINT fk_item_review_review FOREIGN KEY (review_id)    REFERENCES review_links(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

const MAX_LIVE_LINKS = 50;
const MAX_DECISIONS = 500;
const MAX_DECISIONS_PER_MINUTE = 30;

async function ensureApprovalTables(): Promise<void> {
  await ensurePlanItems();
  await ensureReviewTables();
  await ensureTable(CREATE_LINKS);
  await ensureTable(CREATE_DECISIONS);
  await ensureTable(CREATE_ITEM_VIDEOS);
}

interface LinkRow {
  id: string;
  user_id: number;
  title: string;
  starts_at: Date;
  ends_at: Date;
  expires_at: Date;
}

interface DecisionRow {
  id: number;
  plan_item_id: string;
  author: string;
  decision: Decision;
  comment: string;
  created_at: Date;
}

const newToken = () => randomBytes(32).toString("base64url");

const toDecision = ({ id, author, decision, comment, created_at }: DecisionRow): ClientDecision => ({
  id,
  author,
  decision,
  comment,
  decidedAt: created_at.toISOString(),
});

/** Make a link. Returns its secret, kept only as a hash, or null when the user has as many as they may. */
export async function createApproval(
  userId: number,
  { title, startsAt, endsAt }: NewApproval,
): Promise<{ id: string; token: string } | null> {
  await ensureApprovalTables();
  const id = randomUUID();
  const token = newToken();
  return withTransaction(async (conn) => {
    await lockUser(conn, userId);
    const [[live]] = await conn.execute<RowDataPacket[]>(
      "SELECT COUNT(*) AS links FROM approval_links WHERE user_id = ? AND expires_at > UTC_TIMESTAMP()",
      [userId],
    );
    if (Number(live.links) >= MAX_LIVE_LINKS) return null;
    await conn.execute(
      `INSERT INTO approval_links (id, user_id, token_hash, title, starts_at, ends_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP() + INTERVAL ${APPROVAL_DAYS} DAY)`,
      [id, userId, sha256(token), title, new Date(startsAt), new Date(endsAt)],
    );
    return { id, token };
  });
}

/** A new secret for a link, replacing the earlier one. Null when the user has no such link. */
export async function renewApprovalToken(userId: number, id: string): Promise<string | null> {
  await ensureApprovalTables();
  const token = newToken();
  const { affectedRows } = await dbExecute(
    "UPDATE approval_links SET token_hash = ? WHERE id = ? AND user_id = ? AND expires_at > UTC_TIMESTAMP()",
    [sha256(token), id, userId],
  );
  return affectedRows === 1 ? token : null;
}

/** Stop a link working and delete its decisions. False when the user has no such link. */
export async function deleteApproval(userId: number, id: string): Promise<boolean> {
  await ensureApprovalTables();
  const { affectedRows } = await dbExecute("DELETE FROM approval_links WHERE id = ? AND user_id = ?", [id, userId]);
  return affectedRows === 1;
}

/** Delete links that have ended, with what clients wrote on them. */
export async function deleteExpiredApprovals(): Promise<void> {
  if (!isDbConfigured()) return;
  await ensureApprovalTables();
  await dbExecute("DELETE FROM approval_links WHERE expires_at <= UTC_TIMESTAMP()");
}

/** Show a review video with a planned video, or none. False unless both are the user's own. */
export async function setItemVideo(userId: number, itemId: string, reviewId: string | null): Promise<boolean> {
  await ensureApprovalTables();
  const [item] = await dbQuery("SELECT id FROM plan_items WHERE id = ? AND user_id = ?", [itemId, userId]);
  if (!item) return false;
  if (reviewId === null) {
    await dbExecute("DELETE FROM plan_item_reviews WHERE plan_item_id = ?", [itemId]);
    return true;
  }
  const [review] = await dbQuery("SELECT id FROM review_links WHERE id = ? AND user_id = ?", [reviewId, userId]);
  if (!review) return false;
  await dbExecute(
    "INSERT INTO plan_item_reviews (plan_item_id, review_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE review_id = VALUES(review_id)",
    [itemId, reviewId],
  );
  return true;
}

const plannedIn = (link: LinkRow) =>
  listPlanItems(link.user_id, link.starts_at.toISOString(), link.ends_at.toISOString());

const decisionsOn = (linkId: string) =>
  dbQuery<DecisionRow>(
    "SELECT id, plan_item_id, author, decision, comment, created_at FROM approval_decisions WHERE link_id = ? ORDER BY id",
    [linkId],
  );

/** The review video chosen for each of a user's planned videos. */
async function reviewsByItem(userId: number): Promise<Map<string, string>> {
  const rows = await dbQuery<{ plan_item_id: string; review_id: string }>(
    `SELECT v.plan_item_id, v.review_id FROM plan_item_reviews v
       JOIN plan_items p ON p.id = v.plan_item_id WHERE p.user_id = ?`,
    [userId],
  );
  return new Map(rows.map(({ plan_item_id, review_id }) => [plan_item_id, review_id]));
}

/** Only what a client may see of a planned video. */
function toApprovalItem(item: PlanItem, decisions: DecisionRow[]): ApprovalItem {
  const { id, title, passage, reciter, platforms, postAt, status } = item;
  const own = decisions.filter(({ plan_item_id }) => plan_item_id === id).map(toDecision);
  return { id, title, passage, reciter, platforms, postAt, status, decisions: own };
}

/** The user's links that still work, newest first. */
export async function ownApprovals(userId: number): Promise<OwnApproval[]> {
  await ensureApprovalTables();
  const links = await dbQuery<LinkRow>(
    `SELECT id, user_id, title, starts_at, ends_at, expires_at FROM approval_links
      WHERE user_id = ? AND expires_at > UTC_TIMESTAMP() ORDER BY created_at DESC, id`,
    [userId],
  );
  const reviews = await reviewsByItem(userId);
  return Promise.all(
    links.map(async (link) => {
      const [items, decisions] = await Promise.all([plannedIn(link), decisionsOn(link.id)]);
      return {
        id: link.id,
        title: link.title,
        expiresAt: link.expires_at.toISOString(),
        items: items.map((item) => ({ ...toApprovalItem(item, decisions), reviewId: reviews.get(item.id) ?? null })),
      };
    }),
  );
}

// ── For anyone with the link ───────────────────────────────────────────────

/** The link behind a secret, while it lasts and its owner's plan still includes approval. */
async function openLink(token: string): Promise<LinkRow | null> {
  await ensureApprovalTables();
  const [link] = await dbQuery<LinkRow>(
    `SELECT id, user_id, title, starts_at, ends_at, expires_at FROM approval_links
      WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP()`,
    [sha256(token)],
  );
  return link && planAllows(await planOf(link.user_id), "clientApproval") ? link : null;
}

export async function readApproval(token: string): Promise<PublicApproval | null> {
  const link = await openLink(token);
  if (!link) return null;
  const [items, decisions, reviews, videoUrls] = await Promise.all([
    plannedIn(link),
    decisionsOn(link.id),
    reviewsByItem(link.user_id),
    reviewVideoUrls(link.user_id),
  ]);
  return {
    title: link.title,
    expiresAt: link.expires_at.toISOString(),
    items: items.map((item) => ({
      ...toApprovalItem(item, decisions),
      videoUrl: videoUrls.get(reviews.get(item.id) ?? "") ?? null,
    })),
  };
}

export type DecisionOutcome =
  | { status: "added"; decision: ClientDecision }
  | { status: "not-found" | "too-fast" | "full" };

export async function addDecision(token: string, input: DecisionInput): Promise<DecisionOutcome> {
  const link = await openLink(token);
  if (!link) return { status: "not-found" };
  const { itemId, author, decision, comment } = input;
  return withTransaction(async (conn) => {
    // Locking the link makes decisions on it wait for each other, so the limits hold.
    const [[locked]] = await conn.execute<RowDataPacket[]>(
      "SELECT id FROM approval_links WHERE id = ? AND token_hash = ? FOR UPDATE",
      [link.id, sha256(token)],
    );
    const [[item]] = await conn.execute<RowDataPacket[]>(
      "SELECT id FROM plan_items WHERE id = ? AND user_id = ? AND post_at >= ? AND post_at < ?",
      [itemId, link.user_id, link.starts_at, link.ends_at],
    );
    if (!locked || !item) return { status: "not-found" };
    const [[counts]] = await conn.execute<RowDataPacket[]>(
      `SELECT COUNT(*) AS total, COALESCE(SUM(created_at > NOW() - INTERVAL 1 MINUTE), 0) AS recent
         FROM approval_decisions WHERE link_id = ?`,
      [link.id],
    );
    if (Number(counts.total) >= MAX_DECISIONS) return { status: "full" };
    if (Number(counts.recent) >= MAX_DECISIONS_PER_MINUTE) return { status: "too-fast" };
    const [{ insertId }] = await conn.execute<ResultSetHeader>(
      "INSERT INTO approval_decisions (link_id, plan_item_id, author, decision, comment) VALUES (?, ?, ?, ?, ?)",
      [link.id, itemId, author, decision, comment],
    );
    const decidedAt = new Date().toISOString();
    return { status: "added", decision: { id: insertId, author, decision, comment, decidedAt } };
  });
}
