"use client";

import { useEffect, useRef, useState } from "react";
import { FIELD_CLASS, FormError, UploadProgress } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import { usePublishing } from "@/hooks/usePublishing";
import { youtubeDetails } from "@/lib/autopilot/youtube-details";
import type { BatchItem } from "@/lib/batch/queue";
import type { VideoFile } from "@/lib/batch/video-files";
import { addPostedVideo } from "@/lib/content-plan/client";
import type { PlanItem } from "@/lib/content-plan/types";
import type { PostSubject } from "@/lib/publish/post-text";
import { isSignedInToGoogle, loadGoogleSignIn, signInToGoogle, uploadToYouTube, youtubeLink } from "@/lib/publish/youtube";
import { messageOf } from "@/lib/request-json";
import { cn } from "@/lib/utils";

interface Upload {
  item: PlanItem;
  video: VideoFile;
  subject: PostSubject;
}

interface YouTubeUploadsProps {
  items: PlanItem[];
  /** The videos made on this page. Only these can be uploaded. */
  batchItems: BatchItem<VideoFile>[];
  subjects: Map<string, PostSubject>;
  onPosted: (itemId: string) => void;
}

/** Keep the video in the user's history. The upload stands even when this fails. */
async function recordUpload({ id, title, passage, reciter, postAt }: PlanItem, videoId: string): Promise<void> {
  try {
    await addPostedVideo({
      platform: "youtube",
      url: youtubeLink(videoId),
      externalId: videoId,
      title,
      passage,
      reciter,
      durationMs: null,
      planItemId: id,
      postedAt: postAt,
    });
  } catch (err) {
    console.warn("The upload was not added to your videos:", err);
  }
}

/** Uploads finished videos to YouTube, each set to go public at its planned time. */
export function YouTubeUploads({ items, batchItems, subjects, onPosted }: YouTubeUploadsProps) {
  const { youtubeClientId } = usePublishing();
  const [uploadedIds, setUploadedIds] = useState<string[]>([]);
  const [madeForKids, setMadeForKids] = useState<"" | "yes" | "no">("");
  const [current, setCurrent] = useState<{ title: string; progress: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const uploading = useRef<AbortController | null>(null);
  const isUploading = current !== null;

  const uploads = items.flatMap((item): Upload[] => {
    const video = batchItems.find(({ job }) => job.id === item.id)?.video;
    const subject = subjects.get(item.id);
    const isWanted = item.platforms.includes("youtube") && item.status !== "posted" && !uploadedIds.includes(item.id);
    return video && subject && isWanted ? [{ item, video, subject }] : [];
  });
  const canUpload = youtubeClientId !== null && uploads.length > 0;

  useEffect(() => {
    if (canUpload) loadGoogleSignIn().catch((err) => setError(messageOf(err)));
  }, [canUpload]);

  useEffect(() => () => uploading.current?.abort(), []);

  useEffect(() => {
    if (!isUploading) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isUploading]);

  async function uploadOne({ item, video, subject }: Upload, token: string, signal: AbortSignal) {
    if (new Date(item.postAt) <= new Date()) throw new Error(`The time for ${item.title} has passed.`);
    const showProgress = (progress: number) => setCurrent({ title: item.title, progress });
    showProgress(0);
    const details = youtubeDetails(subject, item.postAt, madeForKids === "yes");
    const videoId = await uploadToYouTube(token, await video.open(), details, { onProgress: showProgress, signal });
    setUploadedIds((ids) => [...ids, item.id]);
    onPosted(item.id);
    await recordUpload(item, videoId);
  }

  async function uploadAll(clientId: string) {
    const controller = new AbortController();
    uploading.current = controller;
    const { signal } = controller;
    setError(null);
    try {
      const token = await signInToGoogle(clientId);
      for (const upload of uploads) {
        if (signal.aborted) break;
        // A sign-in window opened without a click gets blocked, so the user has to start again.
        if (!isSignedInToGoogle()) throw new Error("The Google sign-in ended. Upload again to sign in.");
        await uploadOne(upload, token, signal);
      }
    } catch (err) {
      if (!signal.aborted) setError(messageOf(err));
    }
    setCurrent(null);
  }

  if (!canUpload && !isUploading && uploadedIds.length === 0 && !error) return null;
  return (
    <div className="space-y-3 rounded-xl border border-border p-3">
      {current && (
        <div className="space-y-2">
          <UploadProgress label={current.title} progress={current.progress} />
          <Button size="sm" variant="ghost" onClick={() => uploading.current?.abort()}>
            Stop
          </Button>
        </div>
      )}
      {!current && canUpload && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Made for kids"
              value={madeForKids}
              onChange={(e) => setMadeForKids(e.target.value as "yes" | "no")}
              className={cn(FIELD_CLASS, "sm:w-auto")}
            >
              <option value="" disabled>
                Made for kids?
              </option>
              <option value="no">Not made for kids</option>
              <option value="yes">Made for kids</option>
            </select>
            <Button variant="primary" disabled={madeForKids === ""} onClick={() => void uploadAll(youtubeClientId)}>
              Schedule {uploads.length} on YouTube
            </Button>
          </div>
          <p className="text-xs leading-relaxed text-faint">
            By uploading, you certify that you own all rights to this content or are authorized by the owner to publish it
            on YouTube, and that it complies with the{" "}
            <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer" className="underline hover:text-fg">
              YouTube Terms of Service
            </a>
            .
          </p>
        </>
      )}
      {uploadedIds.length > 0 && (
        <p role="status" className="text-xs text-emerald">
          {uploadedIds.length} scheduled on YouTube
        </p>
      )}
      {error && <FormError>{error}</FormError>}
    </div>
  );
}
