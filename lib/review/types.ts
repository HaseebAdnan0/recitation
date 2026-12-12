// Shared by client and server.

const MEGABYTE = 1024 * 1024;
export const REVIEW_MAX_MEGABYTES = 500;
export const REVIEW_MAX_BYTES = REVIEW_MAX_MEGABYTES * MEGABYTE;
export const REVIEW_DAYS = 14;
export const REVIEW_TITLE_MAX = 160;
export const REVIEWER_NAME_MAX = 80;
export const COMMENT_MAX = 1000;
const LONGEST_VIDEO_MS = 24 * 60 * 60 * 1000;

export interface ReviewComment {
  id: number;
  author: string;
  text: string;
  /** Where in the video. */
  atMs: number;
}

interface ReviewState {
  title: string;
  /** ISO date. */
  expiresAt: string;
  /** Name of whoever approved the video. */
  approvedBy: string | null;
  comments: ReviewComment[];
}

/** What someone with the link sees. */
export interface PublicReview extends ReviewState {
  videoUrl: string;
}

/** What the person who made the link sees. */
export interface OwnReview extends ReviewState {
  id: string;
}

export type CommentInput = Omit<ReviewComment, "id">;

export function readText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length > 0 && text.length <= max ? text : null;
}

export function readReviewerName(body: unknown): string | null {
  return readText((body as { author?: unknown } | null)?.author, REVIEWER_NAME_MAX);
}

/** A comment as sent by a viewer, or null when it is malformed. */
export function readComment(body: unknown): CommentInput | null {
  const author = readReviewerName(body);
  const { text: rawText, atMs } = (body ?? {}) as { text?: unknown; atMs?: unknown };
  const text = readText(rawText, COMMENT_MAX);
  if (!author || !text || !Number.isInteger(atMs)) return null;
  const at = atMs as number;
  return at >= 0 && at <= LONGEST_VIDEO_MS ? { author, text, atMs: at } : null;
}

/** The title and size of a video to share, or null when they are malformed. */
export function readUpload(body: unknown): { title: string; bytes: number } | null {
  const { title: rawTitle, bytes } = (body ?? {}) as { title?: unknown; bytes?: unknown };
  const title = readText(rawTitle, REVIEW_TITLE_MAX);
  return title && Number.isInteger(bytes) && (bytes as number) > 0 ? { title, bytes: bytes as number } : null;
}
