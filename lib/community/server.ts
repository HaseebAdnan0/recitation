// ─────────────────────────────────────────────────────────────────────────
// Community data access (recitations + upvotes) — SERVER ONLY.
// Thin query helpers over the MySQL pool; routes stay declarative.
// ─────────────────────────────────────────────────────────────────────────

import { dbQuery, dbExecute, withTransaction } from "@/lib/db/client";
import type {
  AdminReport,
  CommunityRecitation,
  CommunityRecitationDetail,
  CommunitySort,
  UserRole,
} from "@/lib/community/types";
import { getSurahs } from "@/lib/quran/api";
import { matchesSurah } from "@/lib/quran/search";
import type { VerseTiming } from "@/lib/types";

export const PAGE_SIZE = 24;
const MAX_SEARCH_WORDS = 8;

interface RecitationRow {
  id: string;
  user_id: number;
  is_anonymous: number;
  title: string;
  surah_number: number;
  ayah_start: number;
  ayah_end: number;
  reciter_name: string | null;
  audio_key: string;
  audio_url: string;
  duration_ms: number | null;
  upvote_count: number;
  created_at: Date;
  display_name: string | null;
  timings_json?: unknown;
  upvoted?: number;
}

function authorLabel(row: RecitationRow): string | null {
  if (row.is_anonymous) return null;
  return row.display_name || `Reciter ${row.user_id}`;
}

function toCard(row: RecitationRow, viewerId?: number): CommunityRecitation {
  return {
    id: row.id,
    title: row.title,
    surahNumber: row.surah_number,
    ayahStart: row.ayah_start,
    ayahEnd: row.ayah_end,
    reciterName: row.reciter_name,
    audioUrl: row.audio_url,
    durationMs: row.duration_ms,
    upvoteCount: row.upvote_count,
    createdAt: new Date(row.created_at).toISOString(),
    authorName: authorLabel(row),
    isAnonymous: Boolean(row.is_anonymous),
    upvotedByMe: viewerId != null ? Boolean(row.upvoted) : undefined,
    ownedByMe: viewerId != null ? row.user_id === viewerId : undefined,
  };
}

function parseTimings(value: unknown): VerseTiming[] {
  if (Array.isArray(value)) return value as VerseTiming[];
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as VerseTiming[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

/** SQL that is true where every word typed is in the title, reciter or surah name. */
export function searchCondition(search: string): { sql: string; args: string[] } {
  const words = search.split(/\s+/).filter(Boolean).slice(0, MAX_SEARCH_WORDS);
  const args: string[] = [];
  const conditions = words.map((word) => {
    const pattern = `%${word.replace(/[\\%_]/g, "\\$&")}%`;
    args.push(pattern, pattern);
    const surahs = getSurahs().filter((surah) => matchesSurah(surah, word));
    const inSurah = surahs.length > 0 ? ` OR r.surah_number IN (${surahs.map(({ number }) => number).join(", ")})` : "";
    return `(r.title LIKE ? OR r.reciter_name LIKE ?${inSurah})`;
  });
  return { sql: conditions.join(" AND "), args };
}

export interface ListParams {
  search?: string;
  reciter?: string;
  surah?: number;
  sort?: CommunitySort;
  page?: number;
  viewerId?: number;
}

/** Public recitation feed with filtering, sorting, and keyset-free paging. */
export async function listRecitations(
  params: ListParams,
): Promise<{ results: CommunityRecitation[]; hasMore: boolean }> {
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const limit = PAGE_SIZE;
  const offset = (page - 1) * limit;

  const where: string[] = ["r.status = 'public'"];
  const args: Array<string | number> = [params.viewerId ?? 0];
  if (params.reciter) {
    where.push("r.reciter_name = ?");
    args.push(params.reciter);
  }
  if (params.surah) {
    where.push("r.surah_number = ?");
    args.push(params.surah);
  }
  const search = searchCondition(params.search ?? "");
  if (search.sql) {
    where.push(search.sql);
    args.push(...search.args);
  }

  const order =
    params.sort === "new"
      ? "r.created_at DESC, r.id DESC"
      : "r.upvote_count DESC, r.created_at DESC, r.id DESC";

  // limit/offset are server-computed integers (never raw user strings), so
  // inlining them sidesteps mysql2's prepared LIMIT-placeholder quirk safely.
  const sql = `
    SELECT r.id, r.user_id, r.is_anonymous, r.title, r.surah_number,
           r.ayah_start, r.ayah_end, r.reciter_name, r.audio_url,
           r.duration_ms, r.upvote_count, r.created_at, u.display_name,
           EXISTS(
             SELECT 1 FROM upvotes v
             WHERE v.recitation_id = r.id AND v.user_id = ?
           ) AS upvoted
      FROM recitations r
      JOIN users u ON u.id = r.user_id
     WHERE ${where.join(" AND ")}
     ORDER BY ${order}
     LIMIT ${limit + 1} OFFSET ${offset}`;

  const rows = await dbQuery<RecitationRow>(sql, args);
  const hasMore = rows.length > limit;
  const results = rows.slice(0, limit).map((r) => toCard(r, params.viewerId));
  return { results, hasMore };
}

/** One recitation with its per-ayah timings, for opening in the Studio. */
export async function getRecitationDetail(
  id: string,
  viewerId?: number,
): Promise<CommunityRecitationDetail | null> {
  const rows = await dbQuery<RecitationRow>(
    `SELECT r.id, r.user_id, r.is_anonymous, r.title, r.surah_number,
            r.ayah_start, r.ayah_end, r.reciter_name, r.audio_url,
            r.duration_ms, r.upvote_count, r.created_at, r.timings_json,
            u.display_name,
            EXISTS(
              SELECT 1 FROM upvotes v
              WHERE v.recitation_id = r.id AND v.user_id = ?
            ) AS upvoted
       FROM recitations r
       JOIN users u ON u.id = r.user_id
      WHERE r.id = ? AND r.status = 'public'
      LIMIT 1`,
    [viewerId ?? 0, id],
  );
  const row = rows[0];
  if (!row) return null;
  return { ...toCard(row, viewerId), timings: parseTimings(row.timings_json) };
}

/** Distinct reciter labels in the public feed (for the filter dropdown). */
export async function distinctReciters(): Promise<string[]> {
  const rows = await dbQuery<{ reciter_name: string }>(
    `SELECT DISTINCT reciter_name
       FROM recitations
      WHERE status = 'public' AND reciter_name IS NOT NULL AND reciter_name <> ''
      ORDER BY reciter_name ASC`,
  );
  return rows.map((r) => r.reciter_name);
}

export interface InsertRecitationInput {
  id: string;
  userId: number;
  isAnonymous: boolean;
  title: string;
  surahNumber: number;
  ayahStart: number;
  ayahEnd: number;
  reciterName: string | null;
  audioKey: string;
  audioUrl: string;
  mime: string | null;
  durationMs: number | null;
  timings: VerseTiming[];
}

export async function insertRecitation(input: InsertRecitationInput): Promise<void> {
  await dbExecute(
    `INSERT INTO recitations
       (id, user_id, is_anonymous, title, surah_number, ayah_start, ayah_end,
        reciter_name, audio_key, audio_url, mime, duration_ms, timings_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.userId,
      input.isAnonymous ? 1 : 0,
      input.title,
      input.surahNumber,
      input.ayahStart,
      input.ayahEnd,
      input.reciterName,
      input.audioKey,
      input.audioUrl,
      input.mime,
      input.durationMs,
      JSON.stringify(input.timings),
    ],
  );
}

/** Toggle the viewer's upvote and return the fresh state + count. */
export async function toggleUpvote(
  recitationId: string,
  userId: number,
): Promise<{ upvoted: boolean; count: number } | null> {
  return withTransaction(async (conn) => {
    const [exists] = await conn.execute(
      "SELECT 1 FROM recitations WHERE id = ? AND status = 'public' LIMIT 1",
      [recitationId],
    );
    if ((exists as unknown[]).length === 0) return null;

    const [has] = await conn.execute(
      "SELECT 1 FROM upvotes WHERE user_id = ? AND recitation_id = ? LIMIT 1",
      [userId, recitationId],
    );
    const already = (has as unknown[]).length > 0;

    if (already) {
      await conn.execute(
        "DELETE FROM upvotes WHERE user_id = ? AND recitation_id = ?",
        [userId, recitationId],
      );
      await conn.execute(
        "UPDATE recitations SET upvote_count = GREATEST(upvote_count - 1, 0) WHERE id = ?",
        [recitationId],
      );
    } else {
      await conn.execute(
        "INSERT INTO upvotes (user_id, recitation_id) VALUES (?, ?)",
        [userId, recitationId],
      );
      await conn.execute(
        "UPDATE recitations SET upvote_count = upvote_count + 1 WHERE id = ?",
        [recitationId],
      );
    }

    const [countRows] = await conn.execute(
      "SELECT upvote_count FROM recitations WHERE id = ? LIMIT 1",
      [recitationId],
    );
    const count =
      (countRows as Array<{ upvote_count: number }>)[0]?.upvote_count ?? 0;
    return { upvoted: !already, count };
  });
}

export type DeleteOutcome =
  | { status: "ok"; audioKey: string }
  | { status: "forbidden" }
  | { status: "notfound" };

/** Delete a recitation if the actor owns it (or is admin). Returns the R2 key. */
export async function deleteRecitation(
  id: string,
  actor: { id: number; role: UserRole },
): Promise<DeleteOutcome> {
  const rows = await dbQuery<{ user_id: number; audio_key: string }>(
    "SELECT user_id, audio_key FROM recitations WHERE id = ? LIMIT 1",
    [id],
  );
  const row = rows[0];
  if (!row) return { status: "notfound" };
  if (row.user_id !== actor.id && actor.role !== "admin") {
    return { status: "forbidden" };
  }
  await dbExecute("DELETE FROM recitations WHERE id = ?", [id]);
  return { status: "ok", audioKey: row.audio_key };
}

// ── Moderation ───────────────────────────────────────────────────────────────

/** Whether a public recitation with this id exists. */
export async function recitationExists(id: string): Promise<boolean> {
  const rows = await dbQuery<{ one: number }>(
    "SELECT 1 AS one FROM recitations WHERE id = ? AND status = 'public' LIMIT 1",
    [id],
  );
  return rows.length > 0;
}

/** True if this user already has an unresolved report on this recitation. */
async function hasOpenReportFromUser(
  recitationId: string,
  userId: number,
): Promise<boolean> {
  const rows = await dbQuery<{ one: number }>(
    `SELECT 1 AS one FROM reports
      WHERE recitation_id = ? AND reporter_user_id = ? AND resolved_at IS NULL
      LIMIT 1`,
    [recitationId, userId],
  );
  return rows.length > 0;
}

/**
 * File a report. Idempotent per user: a second open report from the same user
 * on the same recitation is a no-op. Returns false if the recitation is gone.
 */
export async function insertReport(input: {
  recitationId: string;
  reporterUserId: number;
  reason: string;
  details: string | null;
}): Promise<boolean> {
  if (!(await recitationExists(input.recitationId))) return false;
  if (await hasOpenReportFromUser(input.recitationId, input.reporterUserId)) {
    return true; // already reported — treat as success
  }
  await dbExecute(
    "INSERT INTO reports (recitation_id, reporter_user_id, reason, details) VALUES (?, ?, ?, ?)",
    [input.recitationId, input.reporterUserId, input.reason, input.details],
  );
  return true;
}

interface AdminReportRow {
  id: number;
  reason: string;
  details: string | null;
  created_at: Date;
  reporter_email: string | null;
  recitation_id: string;
  title: string;
  surah_number: number;
  ayah_start: number;
  ayah_end: number;
  reciter_name: string | null;
  audio_url: string;
  upvote_count: number;
  is_anonymous: number;
  owner_email: string;
  owner_id: number;
}

/** Open (unresolved) reports for the admin moderation queue, newest first. */
export async function listOpenReports(): Promise<AdminReport[]> {
  const rows = await dbQuery<AdminReportRow>(
    `SELECT rep.id, rep.reason, rep.details, rep.created_at,
            reporter.email AS reporter_email,
            rec.id AS recitation_id, rec.title, rec.surah_number,
            rec.ayah_start, rec.ayah_end, rec.reciter_name, rec.audio_url,
            rec.upvote_count, rec.is_anonymous,
            owner.email AS owner_email, owner.id AS owner_id
       FROM reports rep
       JOIN recitations rec ON rec.id = rep.recitation_id
       JOIN users owner ON owner.id = rec.user_id
       LEFT JOIN users reporter ON reporter.id = rep.reporter_user_id
      WHERE rep.resolved_at IS NULL
      ORDER BY rep.created_at DESC
      LIMIT 200`,
  );
  return rows.map((r) => ({
    id: r.id,
    reason: r.reason,
    details: r.details,
    createdAt: new Date(r.created_at).toISOString(),
    reporterEmail: r.reporter_email,
    recitationId: r.recitation_id,
    title: r.title,
    surahNumber: r.surah_number,
    ayahStart: r.ayah_start,
    ayahEnd: r.ayah_end,
    reciterName: r.reciter_name,
    audioUrl: r.audio_url,
    upvoteCount: r.upvote_count,
    isAnonymous: Boolean(r.is_anonymous),
    ownerEmail: r.owner_email,
    ownerId: r.owner_id,
  }));
}

/** Dismiss a report (mark resolved) without deleting the recitation. */
export async function resolveReport(reportId: number): Promise<boolean> {
  const res = await dbExecute(
    "UPDATE reports SET resolved_at = NOW() WHERE id = ? AND resolved_at IS NULL",
    [reportId],
  );
  return res.affectedRows > 0;
}
