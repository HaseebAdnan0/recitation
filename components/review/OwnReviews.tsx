"use client";

import { useEffect, useState } from "react";
import { CommentList } from "@/components/review/CommentList";
import { FIELD_CLASS, FormError } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import { PageSpinner } from "@/components/ui/Modal";
import { messageOf } from "@/lib/request-json";
import { deleteReview, listReviews, renewReviewLink } from "@/lib/review/client";
import type { OwnReview } from "@/lib/review/types";

const onDate = (iso: string) => new Date(iso).toLocaleDateString("en", { dateStyle: "medium" });

/** The review links someone made, with what viewers said. */
export function OwnReviews() {
  const [reviews, setReviews] = useState<OwnReview[] | null>(null);
  const [newLink, setNewLink] = useState<{ id: string; url: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    listReviews()
      .then((found) => current && setReviews(found))
      .catch((err) => current && setError(messageOf(err)));
    return () => {
      current = false;
    };
  }, []);

  async function run(id: string, action: () => Promise<void>) {
    setBusyId(id);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusyId(null);
    }
  }

  function remove({ id, title }: OwnReview) {
    if (!window.confirm(`Delete the link to "${title}"? Its video and comments are deleted too.`)) return;
    void run(id, async () => {
      await deleteReview(id);
      setReviews((prev) => prev && prev.filter((review) => review.id !== id));
    });
  }

  function renew({ id }: OwnReview) {
    if (!window.confirm("Make a new link? The one you shared before stops working.")) return;
    void run(id, async () => {
      setNewLink({ id, url: new URL(await renewReviewLink(id), window.location.origin).href });
    });
  }

  if (!reviews) return error ? <FormError>{error}</FormError> : <PageSpinner />;
  return (
    <div className="space-y-4">
      {error && <FormError>{error}</FormError>}
      {reviews.length === 0 && (
        <p className="text-sm text-muted">No review links. Export a video in the Studio to make one.</p>
      )}
      {reviews.map((review) => (
        <article key={review.id} className="space-y-4 rounded-xl border border-border bg-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="break-words text-sm font-medium text-fg">{review.title}</h2>
              <p className="text-xs text-muted">
                {review.approvedBy && <span className="text-emerald">Approved by {review.approvedBy} · </span>}
                Ends {onDate(review.expiresAt)}
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button size="sm" variant="ghost" disabled={busyId !== null} onClick={() => renew(review)}>
                New link
              </Button>
              <Button size="sm" variant="ghost" disabled={busyId !== null} onClick={() => remove(review)}>
                Delete
              </Button>
            </div>
          </div>
          {newLink?.id === review.id && (
            <input
              readOnly
              aria-label="New review link"
              value={newLink.url}
              onFocus={(e) => e.target.select()}
              className={FIELD_CLASS}
            />
          )}
          <CommentList comments={review.comments} />
        </article>
      ))}
    </div>
  );
}
