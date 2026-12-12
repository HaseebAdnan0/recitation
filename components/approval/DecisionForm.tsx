"use client";

import { useState } from "react";
import { FIELD_CLASS, FormError } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import type { Decision } from "@/lib/approval/types";
import { messageOf } from "@/lib/request-json";
import { COMMENT_MAX } from "@/lib/review/types";

/** Approves one planned video, or asks for changes to it. */
export function DecisionForm({
  hasName,
  onDecide,
}: {
  hasName: boolean;
  onDecide: (decision: Decision, comment: string) => Promise<void>;
}) {
  const [comment, setComment] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: Decision) {
    if (!hasName) return setError("Enter your name at the top first.");
    if (decision === "changes" && !comment.trim()) return setError("Write what to change.");
    setIsBusy(true);
    setError(null);
    try {
      await onDecide(decision, comment.trim());
      setComment("");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <textarea
        rows={2}
        aria-label="Comment"
        placeholder="Comment"
        maxLength={COMMENT_MAX}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        className={FIELD_CLASS}
      />
      {error && <FormError>{error}</FormError>}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" disabled={isBusy} onClick={() => void decide("changes")}>
          Ask for changes
        </Button>
        <Button type="button" size="sm" variant="emerald" disabled={isBusy} onClick={() => void decide("approved")}>
          Approve
        </Button>
      </div>
    </div>
  );
}
