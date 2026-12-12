"use client";

import { putVideo } from "@/lib/publish/upload";
import { requestJson } from "@/lib/request-json";
import type { CommentInput, OwnReview, PublicReview, ReviewComment } from "@/lib/review/types";

const HTTP_OK = 200;

/** Upload a video and make its review link. Returns the link's path, which can't be shown again. */
export async function createReview({
  title,
  file,
  onProgress,
  signal,
}: {
  title: string;
  file: Blob;
  onProgress: (fraction: number) => void;
  signal: AbortSignal;
}): Promise<string> {
  const { id, putUrl } = await requestJson<{ id: string; putUrl: string }>("/api/reviews", "POST", {
    title,
    bytes: file.size,
  });
  try {
    const { status } = await putVideo({ url: putUrl, file, onProgress, signal });
    if (status !== HTTP_OK) throw new Error("The upload failed. Try again.");
    return await renewReviewLink(id);
  } catch (err) {
    await deleteReview(id).catch(() => {});
    throw err;
  }
}

export const listReviews = async () => (await requestJson<{ reviews: OwnReview[] }>("/api/reviews")).reviews;

export const deleteReview = (id: string) => requestJson(`/api/reviews/${id}`, "DELETE");

/** A new link to the same video. The old one stops working. */
export const renewReviewLink = async (id: string) =>
  (await requestJson<{ path: string }>(`/api/reviews/${id}/link`, "POST")).path;

export const openReview = (token: string) => requestJson<PublicReview>(`/api/review/${token}`);

export const addComment = async (token: string, input: CommentInput) =>
  (await requestJson<{ comment: ReviewComment }>(`/api/review/${token}/comments`, "POST", input)).comment;

export const approve = (token: string, author: string) =>
  requestJson(`/api/review/${token}/approve`, "POST", { author });
