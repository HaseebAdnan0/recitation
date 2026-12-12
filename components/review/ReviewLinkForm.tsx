"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Field, FIELD_CLASS, FormError, UploadProgress } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import { ShareLink } from "@/components/ui/ShareLink";
import { UploadCancelled } from "@/lib/publish/upload";
import { messageOf } from "@/lib/request-json";
import { createReview } from "@/lib/review/client";
import { REVIEW_DAYS, REVIEW_MAX_BYTES, REVIEW_MAX_MEGABYTES, REVIEW_TITLE_MAX } from "@/lib/review/types";

/** Uploads a finished video and gives a link for others to watch and comment on it. */
export function ReviewLinkForm({ file, onBack }: { file: File; onBack: () => void }) {
  const [title, setTitle] = useState(() => file.name.replace(/\.mp4$/i, "").slice(0, REVIEW_TITLE_MAX));
  const [progress, setProgress] = useState<number | null>(null);
  const [path, setPath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const upload = useRef<AbortController | null>(null);

  useEffect(() => () => upload.current?.abort(), []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setProgress(0);
    const controller = new AbortController();
    upload.current = controller;
    try {
      setPath(await createReview({ title: title.trim(), file, onProgress: setProgress, signal: controller.signal }));
    } catch (err) {
      if (!(err instanceof UploadCancelled)) setError(messageOf(err));
    } finally {
      setProgress(null);
    }
  }

  if (path) {
    return (
      <div className="space-y-4">
        <p role="status" className="text-sm text-fg">
          The link is ready. Copy it now: we can&apos;t show it again.
        </p>
        <input
          readOnly
          aria-label="Review link"
          value={new URL(path, window.location.origin).href}
          onFocus={(e) => e.target.select()}
          className={FIELD_CLASS}
        />
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="ghost" onClick={onBack}>
            Back
          </Button>
          <Link href="/reviews" target="_blank" className="px-2 text-sm text-muted underline hover:text-fg">
            See comments
          </Link>
          <ShareLink path={() => path} title={title} label="Copy link" />
        </div>
      </div>
    );
  }

  if (progress !== null) {
    return (
      <div className="space-y-4">
        <UploadProgress label="Uploading…" progress={progress < 1 ? progress : null} />
        <div className="flex justify-end">
          <Button variant="ghost" onClick={() => upload.current?.abort()}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  const isTooBig = file.size > REVIEW_MAX_BYTES;
  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4">
      {error && <FormError>{error}</FormError>}
      {isTooBig && (
        <FormError>This video is larger than {REVIEW_MAX_MEGABYTES} MB. Export it at a lower resolution.</FormError>
      )}
      <Field label="Title">
        <input
          required
          maxLength={REVIEW_TITLE_MAX}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={FIELD_CLASS}
        />
      </Field>
      <p className="text-sm text-muted">
        Anyone with the link can watch, comment and approve for {REVIEW_DAYS} days, without an account.
      </p>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" variant="primary" disabled={isTooBig || !title.trim()}>
          Make review link
        </Button>
      </div>
    </form>
  );
}
