// Planned videos and where finished ones were posted: safe to import from client and server.

export const POST_PLATFORMS = ["youtube", "instagram", "tiktok", "facebook"] as const;
export type PostPlatform = (typeof POST_PLATFORMS)[number];

export const PLAN_STATUSES = ["planned", "made", "posted"] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

export const VIDEO_TITLE_MAX = 160;

export interface VideoPassage {
  surah: number;
  fromAyah: number;
  toAyah: number;
}

/** What a video is made of, as far as it is known. */
export interface VideoSubject {
  title: string;
  passage: VideoPassage | null;
  /** The reciter's name as shown to people. */
  reciter: string | null;
}

export interface NewPlanItem extends VideoSubject {
  platforms: PostPlatform[];
  /** ISO time the video should go out. */
  postAt: string;
  /** The Studio project the video is made from, once there is one. */
  projectId: string | null;
  /** The autopilot that planned it. Null when a person did. */
  autopilotId: string | null;
}

export interface PlanItem extends NewPlanItem {
  id: string;
  status: PlanStatus;
}

export interface NewPostedVideo extends VideoSubject {
  platform: PostPlatform;
  url: string;
  /** The platform's own id for the video. */
  externalId: string | null;
  durationMs: number | null;
  planItemId: string | null;
  /** ISO time it went or goes public. */
  postedAt: string;
}

export interface PostedVideo extends NewPostedVideo {
  id: string;
  /** Null until the platform has told us. */
  views: number | null;
  likes: number | null;
  /** ISO time the numbers were read. */
  statsAt: string | null;
}

/** How the connected Instagram account did lately. */
export interface AccountNumbers {
  username: string;
  days: number;
  reach: number | null;
  views: number | null;
}

/** What came of reading the numbers from Instagram. */
export type NumbersOutcome =
  | { status: "read"; account: AccountNumbers }
  /** This server can't ask Instagram for numbers yet. */
  | { status: "unavailable" }
  | { status: "disconnected" }
  /** The account was connected without permission to read its numbers. */
  | { status: "reconnect" };
