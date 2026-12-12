"use client";

import { useState } from "react";
import { FormError } from "@/components/publish/PublishForm";
import { Button, buttonClass } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { deletePostedVideo } from "@/lib/content-plan/client";
import { PLATFORM_NAMES } from "@/lib/content-plan/post-links";
import type { PostedVideo } from "@/lib/content-plan/types";
import { segmentLabel } from "@/lib/quran/segments";
import { messageOf } from "@/lib/request-json";

/** A posted video's details, with a link to it. */
export function PostedVideoDialog({
  video,
  onClose,
  onDone,
}: {
  video: PostedVideo;
  onClose: () => void;
  onDone: () => void;
}) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { id, title, platform, url, passage, reciter, postedAt, views, likes } = video;

  const details = [
    passage && segmentLabel(passage),
    reciter,
    new Date(postedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }),
    views !== null && `${views.toLocaleString()} views`,
    likes !== null && `${likes.toLocaleString()} likes`,
  ].filter((detail) => typeof detail === "string");

  async function remove() {
    if (!window.confirm(`Delete "${title}" from your videos? It stays on ${PLATFORM_NAMES[platform]}.`)) return;
    setIsBusy(true);
    try {
      await deletePostedVideo(id);
      onDone();
    } catch (err) {
      setError(messageOf(err));
      setIsBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={PLATFORM_NAMES[platform]}>
      <div className="space-y-4 p-5">
        <div className="space-y-1">
          <p className="break-words text-sm font-medium text-fg">{title}</p>
          {details.map((detail) => (
            <p key={detail} className="text-sm text-muted">
              {detail}
            </p>
          ))}
        </div>
        {error && <FormError>{error}</FormError>}
        <div className="flex justify-between gap-2">
          <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => void remove()}>
            Delete
          </Button>
          <a href={url} target="_blank" rel="noreferrer" className={buttonClass({ variant: "primary", size: "sm" })}>
            Open on {PLATFORM_NAMES[platform]}
          </a>
        </div>
      </div>
    </Modal>
  );
}
