"use client";

import { useEffect, useRef, useState } from "react";
import { CommentList } from "@/components/review/CommentList";
import { Field, FIELD_CLASS, FormError } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import { PageSpinner } from "@/components/ui/Modal";
import { messageOf } from "@/lib/request-json";
import { addComment, approve, openReview } from "@/lib/review/client";
import { COMMENT_MAX, REVIEWER_NAME_MAX, type PublicReview } from "@/lib/review/types";
import { formatDuration } from "@/lib/utils";

/** Watch a shared video, comment on moments of it, and approve it. */
export function ReviewView({ token }: { token: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [review, setReview] = useState<PublicReview | null>(null);
  const [author, setAuthor] = useState("");
  const [text, setText] = useState("");
  const [atMs, setAtMs] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    openReview(token)
      .then((found) => current && setReview(found))
      .catch((err) => current && setError(messageOf(err)));
    return () => {
      current = false;
    };
  }, [token]);

  function seek(ms: number) {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.currentTime = ms / 1000;
  }

  async function run(action: () => Promise<void>) {
    setIsBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsBusy(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    void run(async () => {
      const added = await addComment(token, { author: author.trim(), text: text.trim(), atMs });
      setText("");
      setReview(
        (prev) =>
          prev && { ...prev, comments: [...prev.comments, added].sort((a, b) => a.atMs - b.atMs || a.id - b.id) },
      );
    });
  }

  function approveVideo() {
    if (!author.trim()) return setError("Enter your name, then approve.");
    void run(async () => {
      await approve(token, author.trim());
      setReview((prev) => prev && { ...prev, approvedBy: prev.approvedBy ?? author.trim() });
    });
  }

  if (!review) {
    return error ? <p className="py-16 text-center text-sm text-muted">{error}</p> : <PageSpinner />;
  }

  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <video
        ref={videoRef}
        src={review.videoUrl}
        controls
        playsInline
        preload="metadata"
        onTimeUpdate={({ currentTarget }) => setAtMs(Math.round(currentTarget.currentTime * 1000))}
        onError={() => setError("The video did not load. Reload the page.")}
        className="max-h-[70vh] w-full rounded-xl border border-border bg-black md:sticky md:top-20"
      />
      <div className="space-y-5">
        <h1 className="break-words text-lg font-medium text-fg">{review.title}</h1>
        {error && <FormError>{error}</FormError>}
        <form onSubmit={submit} className="space-y-3">
          <Field label="Your name">
            <input
              required
              maxLength={REVIEWER_NAME_MAX}
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className={FIELD_CLASS}
            />
          </Field>
          <Field label={`Comment at ${formatDuration(atMs)}`}>
            <textarea
              required
              rows={3}
              maxLength={COMMENT_MAX}
              value={text}
              onFocus={() => videoRef.current?.pause()}
              onChange={(e) => setText(e.target.value)}
              className={FIELD_CLASS}
            />
          </Field>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {review.approvedBy ? (
              <span className="me-auto text-sm text-emerald">Approved by {review.approvedBy}</span>
            ) : (
              <Button type="button" variant="emerald" disabled={isBusy} onClick={approveVideo}>
                Approve video
              </Button>
            )}
            <Button type="submit" variant="primary" disabled={isBusy}>
              Add comment
            </Button>
          </div>
        </form>
        <CommentList comments={review.comments} onSeek={seek} />
      </div>
    </div>
  );
}
