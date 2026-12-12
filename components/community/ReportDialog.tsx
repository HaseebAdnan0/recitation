"use client";

import { useState } from "react";
import { Modal, Spinner } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/controls";
import { cn } from "@/lib/utils";
import {
  REPORT_REASONS,
  REPORT_DETAILS_MAX,
  type ReportReason,
} from "@/lib/community/types";

type Status = "idle" | "sending" | "done" | "error";

/** Report a recitation to moderators. Requires a chosen reason. */
export function ReportDialog({
  open,
  onClose,
  recitationId,
  recitationTitle,
}: {
  open: boolean;
  onClose: () => void;
  recitationId: string | null;
  recitationTitle: string;
}) {
  const [reason, setReason] = useState<ReportReason | "">("");
  const [details, setDetails] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setReason("");
    setDetails("");
    setStatus("idle");
    setError(null);
  }

  function handleClose() {
    onClose();
    setTimeout(reset, 0);
  }

  async function submit() {
    if (!reason || !recitationId) {
      setError("Choose a reason.");
      return;
    }
    setStatus("sending");
    setError(null);
    try {
      const res = await fetch(`/api/recitations/${recitationId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, details: details.trim() || undefined }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "Submitting the report failed. Try again.");
      }
      setStatus("done");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Submitting the report failed. Try again.");
    }
  }

  return (
    <Modal open={open} onClose={handleClose} title="Report recitation">
      <div className="space-y-4 p-5">
        {status === "done" ? (
          <div className="space-y-3 text-center">
            <p className="text-sm text-fg">Report submitted. A moderator will review the recitation.</p>
            <div className="flex justify-center">
              <Button variant="ghost" onClick={handleClose}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted">
              Reporting <span className="text-fg">{recitationTitle}</span>. Tell us
              what&apos;s wrong.
            </p>
            {error && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {error}
              </div>
            )}
            <div className="space-y-2">
              <Eyebrow>Reason</Eyebrow>
              <div className="grid gap-2">
                {REPORT_REASONS.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => setReason(r.value)}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-start text-sm transition-colors",
                      reason === r.value
                        ? "border-emerald/60 bg-emerald/10 text-emerald"
                        : "border-border bg-surface text-muted hover:border-border-strong hover:text-fg",
                    )}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Eyebrow>Details (optional)</Eyebrow>
              <textarea
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                maxLength={REPORT_DETAILS_MAX}
                rows={3}
                placeholder="Add details for the moderator."
                className="w-full resize-none rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-fg outline-none transition-colors placeholder:text-faint focus:border-border-strong"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={handleClose}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => void submit()}
                disabled={status === "sending" || !reason}
              >
                {status === "sending" ? (
                  <>
                    <Spinner className="h-4 w-4" /> Submitting…
                  </>
                ) : (
                  "Submit report"
                )}
              </Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
