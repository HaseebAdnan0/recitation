"use client";

import {
  VIDEO_TITLE_MAX,
  type NewPlanItem,
  type NewPostedVideo,
  type NumbersOutcome,
  type PlanItem,
  type PostedVideo,
  type PostPlatform,
} from "@/lib/content-plan/types";
import { YOUTUBE_APPROVED } from "@/lib/publish/reviews";
import type { PostSubject } from "@/lib/publish/post-text";
import { requestJson } from "@/lib/request-json";

export type PlanInput = Omit<NewPlanItem, "autopilotId">;

/** Plans between two ISO times, and every posted video. */
export const listVideos = (from: string, until: string) =>
  requestJson<{ items: PlanItem[]; posted: PostedVideo[] }>(`/api/videos?${new URLSearchParams({ from, until })}`);

export const addPlanItem = (item: PlanInput) => requestJson("/api/videos/plan", "POST", item);

export const changePlanItem = (id: string, changes: Partial<PlanInput & Pick<PlanItem, "status">>) =>
  requestJson(`/api/videos/plan/${id}`, "PATCH", changes);

export const deletePlanItem = (id: string) => requestJson(`/api/videos/plan/${id}`, "DELETE");

export const addPostedVideo = (video: NewPostedVideo & { projectId?: string | null }) =>
  requestJson("/api/videos/posted", "POST", video);

export const deletePostedVideo = (id: string) => requestJson(`/api/videos/posted/${id}`, "DELETE");

/** Have the server read the latest numbers from Instagram. */
export const readNumbers = () => requestJson<NumbersOutcome>("/api/videos/numbers", "POST");

/** Keep a record of a post that just went out. The post stands even when this fails. */
export function recordPost(
  { passage, ayahs, reciter, projectId }: PostSubject,
  post: {
    platform: PostPlatform;
    title: string;
    url: string;
    externalId: string | null;
    seconds: number | null;
    postedAt: Date;
  },
): void {
  if (post.platform === "youtube" && !YOUTUBE_APPROVED) return;
  addPostedVideo({
    platform: post.platform,
    title: (post.title.trim() || passage || "Untitled").slice(0, VIDEO_TITLE_MAX),
    passage: ayahs ?? null,
    reciter,
    url: post.url,
    externalId: post.externalId,
    durationMs: post.seconds ? Math.round(post.seconds * 1000) : null,
    planItemId: null,
    postedAt: post.postedAt.toISOString(),
    projectId,
  }).catch((err) => console.warn("The post was not added to your videos:", err));
}
