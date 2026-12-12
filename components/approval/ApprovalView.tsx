"use client";

import { useEffect, useState } from "react";
import { DecisionForm } from "@/components/approval/DecisionForm";
import { ItemSummary } from "@/components/approval/ItemSummary";
import { Field, FIELD_CLASS } from "@/components/publish/PublishForm";
import { PageSpinner } from "@/components/ui/Modal";
import { openApproval, sendDecision } from "@/lib/approval/client";
import type { Decision, PublicApproval } from "@/lib/approval/types";
import { messageOf } from "@/lib/request-json";
import { REVIEWER_NAME_MAX } from "@/lib/review/types";

/** A month of planned videos, for a client to approve one by one. */
export function ApprovalView({ token }: { token: string }) {
  const [approval, setApproval] = useState<PublicApproval | null>(null);
  const [author, setAuthor] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    openApproval(token)
      .then((found) => current && setApproval(found))
      .catch((err) => current && setError(messageOf(err)));
    return () => {
      current = false;
    };
  }, [token]);

  async function decide(itemId: string, decision: Decision, comment: string) {
    const added = await sendDecision(token, { itemId, author: author.trim(), decision, comment });
    setApproval(
      (prev) =>
        prev && {
          ...prev,
          items: prev.items.map((item) =>
            item.id === itemId ? { ...item, decisions: [...item.decisions, added] } : item,
          ),
        },
    );
  }

  if (!approval) {
    return error ? <p className="py-16 text-center text-sm text-muted">{error}</p> : <PageSpinner />;
  }
  return (
    <div className="space-y-5">
      <h1 className="break-words font-display text-3xl text-fg">{approval.title}</h1>
      <Field label="Your name">
        <input
          maxLength={REVIEWER_NAME_MAX}
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          className={FIELD_CLASS}
        />
      </Field>
      {approval.items.length === 0 && <p className="text-sm text-muted">No videos planned yet.</p>}
      {approval.items.map((item) => (
        <article key={item.id} className="space-y-4 rounded-xl border border-border bg-surface p-4">
          <ItemSummary item={item} />
          {item.videoUrl && (
            <video
              src={item.videoUrl}
              controls
              playsInline
              preload="metadata"
              className="max-h-[60vh] w-full rounded-lg bg-black"
            />
          )}
          <DecisionForm
            hasName={author.trim().length > 0}
            onDecide={(decision, comment) => decide(item.id, decision, comment)}
          />
        </article>
      ))}
    </div>
  );
}
