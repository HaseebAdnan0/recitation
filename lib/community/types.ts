// ─────────────────────────────────────────────────────────────────────────
// Shared contract for the community feature (accounts + published
// recitations + upvotes). Safe to import from client and server — no secrets.
// ─────────────────────────────────────────────────────────────────────────

import type { Standing } from "@/lib/plans/standing";
import type { VerseTiming } from "@/lib/types";

export type UserRole = "user" | "admin";

/** The signed-in viewer, as returned by GET /api/auth/me. */
export interface SessionUser extends Standing {
  id: number;
  email: string;
  displayName: string | null;
  role: UserRole;
}

/** A community recitation card (list view, public-safe). */
export interface CommunityRecitation {
  id: string;
  title: string;
  surahNumber: number;
  ayahStart: number;
  ayahEnd: number;
  /** Free-text reciter label used by the Library filter. */
  reciterName: string | null;
  /** Public, browser-playable audio URL (Cloudflare R2). */
  audioUrl: string;
  durationMs: number | null;
  upvoteCount: number;
  /** ISO timestamp. */
  createdAt: string;
  /** Uploader's display name, or null when posted anonymously. */
  authorName: string | null;
  isAnonymous: boolean;
  /** Whether the current viewer has upvoted (omitted when signed out). */
  upvotedByMe?: boolean;
  /** Whether the current viewer owns this recitation (controls delete). */
  ownedByMe?: boolean;
}

/** Full recitation, including per-ayah timings, for opening in the Studio. */
export interface CommunityRecitationDetail extends CommunityRecitation {
  timings: VerseTiming[];
}

export type CommunitySort = "top" | "new";

/** Query parameters for GET /api/recitations. */
export interface CommunityListQuery {
  search?: string;
  reciter?: string;
  surah?: number;
  sort?: CommunitySort;
  page?: number;
}

export interface CommunityListResponse {
  results: CommunityRecitation[];
  page: number;
  hasMore: boolean;
  /** Present when the backend is not configured (missing DB/R2 env). */
  disabled?: boolean;
}

/** Payload to finalise a publish after the audio is uploaded to R2. */
export interface PublishRecitationInput {
  uploadId: string;
  title: string;
  surahNumber: number;
  ayahStart: number;
  ayahEnd: number;
  reciterName?: string;
  isAnonymous: boolean;
  durationMs?: number;
  timings: VerseTiming[];
}

export const PUBLISH_LIMITS = {
  /** Max audio upload size accepted for a published recitation (bytes). */
  maxAudioBytes: 60 * 1024 * 1024,
  titleMax: 160,
  reciterNameMax: 120,
} as const;

// ─── Moderation ──────────────────────────────────────────────────────────────

export const REPORT_REASONS = [
  { value: "inappropriate", label: "Inappropriate content" },
  { value: "copyright", label: "Copyright concern" },
  { value: "mislabeled", label: "Wrong or mislabeled" },
  { value: "spam", label: "Spam" },
  { value: "other", label: "Other" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["value"];

export const REPORT_DETAILS_MAX = 500;

/** A reported recitation in the admin moderation queue. */
export interface AdminReport {
  id: number;
  reason: string;
  details: string | null;
  createdAt: string;
  reporterEmail: string | null;
  recitationId: string;
  title: string;
  surahNumber: number;
  ayahStart: number;
  ayahEnd: number;
  reciterName: string | null;
  audioUrl: string;
  upvoteCount: number;
  isAnonymous: boolean;
  ownerEmail: string;
  ownerId: number;
}
