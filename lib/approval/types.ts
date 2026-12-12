// Links for a client to approve a month of planned videos. Shared by client and server.

import type { PlanStatus, PostPlatform, VideoPassage } from "@/lib/content-plan/types";
import { COMMENT_MAX, readReviewerName, readText } from "@/lib/review/types";

export const APPROVAL_DAYS = 60;
export const APPROVAL_TITLE_MAX = 80;

const MONTH_PATTERN = /^\d{4}-(?:0[1-9]|1[0-2])$/;
/** The furthest a time zone is from UTC. */
const MAX_ZONE_OFFSET_MS = 14 * 60 * 60 * 1000;

export const DECISIONS = ["approved", "changes"] as const;
export type Decision = (typeof DECISIONS)[number];

export interface ClientDecision {
  id: number;
  author: string;
  decision: Decision;
  comment: string;
  /** ISO time. */
  decidedAt: string;
}

export interface ApprovalItem {
  id: string;
  title: string;
  passage: VideoPassage | null;
  reciter: string | null;
  platforms: PostPlatform[];
  postAt: string;
  status: PlanStatus;
  /** Oldest first, so the last one stands. */
  decisions: ClientDecision[];
}

/** What someone with the link sees. */
export interface PublicApproval {
  title: string;
  expiresAt: string;
  items: Array<ApprovalItem & { videoUrl: string | null }>;
}

/** What the person who made the link sees. */
export interface OwnApproval {
  id: string;
  title: string;
  expiresAt: string;
  items: Array<ApprovalItem & { reviewId: string | null }>;
}

export interface NewApproval {
  title: string;
  /** When the month starts and ends where its owner is, as ISO times. */
  startsAt: string;
  endsAt: string;
}

export interface DecisionInput {
  itemId: string;
  author: string;
  decision: Decision;
  comment: string;
}

const isNearUtc = (time: number, utc: number) => Math.abs(time - utc) <= MAX_ZONE_OFFSET_MS;

/** The link to make, or null when it is malformed. */
export function readNewApproval(body: unknown): NewApproval | null {
  const { title: rawTitle, month, startsAt, endsAt } = (body ?? {}) as Record<string, unknown>;
  const title = readText(rawTitle, APPROVAL_TITLE_MAX);
  if (!title || typeof month !== "string" || !MONTH_PATTERN.test(month)) return null;
  if (typeof startsAt !== "string" || typeof endsAt !== "string") return null;
  const [year, monthNumber] = month.split("-").map(Number);
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  if (!isNearUtc(start, Date.UTC(year, monthNumber - 1)) || !isNearUtc(end, Date.UTC(year, monthNumber))) return null;
  return { title, startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString() };
}

/** A client's decision, or null when it is malformed. Asking for changes needs a comment. */
export function readDecision(body: unknown): DecisionInput | null {
  const { itemId, decision, comment: rawComment } = (body ?? {}) as Record<string, unknown>;
  const author = readReviewerName(body);
  const comment = readText(rawComment, COMMENT_MAX);
  const isBlank = typeof rawComment === "string" && rawComment.trim() === "";
  if (!author || typeof itemId !== "string" || !DECISIONS.includes(decision as Decision)) return null;
  if (comment) return { itemId, author, decision: decision as Decision, comment };
  return isBlank && decision === "approved" ? { itemId, author, decision, comment: "" } : null;
}
