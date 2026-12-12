"use client";

import { useEffect, useState } from "react";
import { ItemSummary } from "@/components/approval/ItemSummary";
import { NewApprovalForm } from "@/components/approval/NewApprovalForm";
import { useSession } from "@/components/auth/SessionProvider";
import { FIELD_CLASS, FormError } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import { PageSpinner } from "@/components/ui/Modal";
import { PlanLink } from "@/components/ui/PlanLink";
import { ShareLink } from "@/components/ui/ShareLink";
import { createApproval, deleteApproval, listApprovals, renewApprovalLink, setItemVideo } from "@/lib/approval/client";
import type { OwnApproval } from "@/lib/approval/types";
import { planAllows } from "@/lib/plans/plans";
import { messageOf } from "@/lib/request-json";
import { listReviews } from "@/lib/review/client";
import type { OwnReview } from "@/lib/review/types";

const onDate = (iso: string) => new Date(iso).toLocaleDateString("en", { dateStyle: "medium" });

/** The approval links someone made, with what clients decided. */
export function OwnApprovals() {
  const { user } = useSession();
  const [approvals, setApprovals] = useState<OwnApproval[] | null>(null);
  const [reviews, setReviews] = useState<OwnReview[]>([]);
  const [newLink, setNewLink] = useState<{ id: string; path: string } | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    Promise.all([listApprovals(), listReviews()])
      .then(([foundApprovals, foundReviews]) => {
        if (!current) return;
        setApprovals(foundApprovals);
        setReviews(foundReviews);
      })
      .catch((err) => current && setError(messageOf(err)));
    return () => {
      current = false;
    };
  }, []);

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

  const create = (title: string, month: string) =>
    void run(async () => {
      setNewLink(await createApproval(title, month));
      setApprovals(await listApprovals());
    });

  function renew({ id }: OwnApproval) {
    if (!window.confirm("Make a new link? The one you shared before stops working.")) return;
    void run(async () => setNewLink({ id, path: await renewApprovalLink(id) }));
  }

  function remove({ id, title }: OwnApproval) {
    if (!window.confirm(`Delete the link "${title}"? Its decisions and comments are deleted too.`)) return;
    void run(async () => {
      await deleteApproval(id);
      setApprovals((prev) => prev && prev.filter((approval) => approval.id !== id));
    });
  }

  const chooseVideo = (itemId: string, reviewId: string | null) =>
    void run(async () => {
      await setItemVideo(itemId, reviewId);
      setApprovals(await listApprovals());
    });

  if (!approvals) return error ? <FormError>{error}</FormError> : <PageSpinner />;
  const canApprove = Boolean(user && planAllows(user.plan, "clientApproval"));
  return (
    <div className="space-y-4">
      {canApprove ? (
        <NewApprovalForm disabled={isBusy} onCreate={create} />
      ) : (
        <PlanLink feature="clientApproval">Links for clients to approve videos</PlanLink>
      )}
      {error && <FormError>{error}</FormError>}
      {approvals.map((approval) => (
        <article key={approval.id} className="space-y-4 rounded-xl border border-border bg-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="break-words text-base font-medium text-fg">{approval.title}</h2>
              <p className="text-xs text-muted">Ends {onDate(approval.expiresAt)}</p>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => renew(approval)}>
                New link
              </Button>
              <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => remove(approval)}>
                Delete
              </Button>
            </div>
          </div>
          {newLink?.id === approval.id && <NewLink path={newLink.path} title={approval.title} />}
          {approval.items.length === 0 && <p className="text-sm text-muted">No videos planned this month.</p>}
          <ul className="divide-y divide-border">
            {approval.items.map((item) => (
              <li key={item.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                <ItemSummary item={item} />
                {canApprove && reviews.length > 0 && (
                  <select
                    aria-label={`Video for ${item.title}`}
                    disabled={isBusy}
                    value={item.reviewId ?? ""}
                    onChange={(e) => chooseVideo(item.id, e.target.value || null)}
                    className={FIELD_CLASS}
                  >
                    <option value="">No video</option>
                    {reviews.map(({ id, title }) => (
                      <option key={id} value={id}>
                        {title}
                      </option>
                    ))}
                  </select>
                )}
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}

function NewLink({ path, title }: { path: string; title: string }) {
  return (
    <div className="space-y-2">
      <p role="status" className="text-sm text-fg">
        Copy the link now: we can&apos;t show it again.
      </p>
      <div className="flex items-center gap-2">
        <input
          readOnly
          aria-label="Approval link"
          value={new URL(path, window.location.origin).href}
          onFocus={(e) => e.target.select()}
          className={FIELD_CLASS}
        />
        <ShareLink path={() => path} title={title} label="Copy link" />
      </div>
    </div>
  );
}
