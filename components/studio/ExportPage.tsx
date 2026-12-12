"use client";

import { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { Spinner } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { MessageText } from "@/components/ui/MessageText";
import { ExportResult } from "@/components/publish/ExportResult";
import { ResolutionNote } from "@/components/studio/ResolutionNote";
import type { CaptionTrack } from "@/lib/publish/captions";
import { useVideoExport, type ExportInput } from "@/hooks/useVideoExport";
import type { PostSubject } from "@/lib/publish/post-text";
import { cn, formatEstimate } from "@/lib/utils";

/** Marks the page in the address, so the browser's Back button returns to the editor. */
export const EXPORT_HASH = "#export";

/** Go back to the editor. */
function leave(onClose: () => void) {
  if (window.location.hash === EXPORT_HASH) window.history.back();
  else onClose();
}

/** Fills the window while a video is exported and published. */
export function ExportPage({
  open,
  onClose,
  input,
  subject,
  captions,
}: {
  open: boolean;
  onClose: () => void;
  input: ExportInput | null;
  subject: PostSubject;
  captions: CaptionTrack[];
}) {
  const { status, progress, resultUrl, resultBlob, error, start, cancel, reset } = useVideoExport();

  // Auto-start when the page opens with a fresh input.
  useEffect(() => {
    if (open && input && status === "idle") {
      void start(input);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, input]);

  // Reset state when the page closes so re-opening starts clean.
  useEffect(() => {
    if (!open) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const inProgress = status === "preparing" || status === "rendering" || status === "encoding";
  const hasWork = open && (inProgress || status === "done");
  const pageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    window.addEventListener("popstate", onClose);
    const scrolling = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    pageRef.current?.focus();
    return () => {
      window.removeEventListener("popstate", onClose);
      document.body.style.overflow = scrolling;
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!hasWork) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasWork]);

  const fileName = input?.fileName || "recitation.mp4";
  const estimate = useMemo(
    () => (input ? formatEstimate(input.timeline.durationMs) : ""),
    [input],
  );

  const handleClose = () => {
    if (inProgress) cancel();
    leave(onClose);
  };

  const handleRenderAgain = () => {
    if (!input) return;
    reset();
    // start() guards against concurrent runs; reset() returns us to idle.
    void start(input);
  };

  const stageLabel = (() => {
    switch (status) {
      case "preparing":
        return "Preparing…";
      case "rendering":
        return `Rendering… ${Math.round(progress * 100)}%`;
      case "encoding":
        return progress > 0 ? `Encoding MP4… ${Math.round(progress * 100)}%` : "Encoding MP4…";
      default:
        return "";
    }
  })();

  if (!open) return null;

  return createPortal(
    <div
      ref={pageRef}
      role="dialog"
      aria-modal="true"
      aria-label="Export video"
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-bg outline-none"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-border bg-bg-soft px-4 py-3">
        <button
          type="button"
          onClick={handleClose}
          className="flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-fg"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="rtl:-scale-x-100">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Back to editing
        </button>
        <span className="h-4 w-px bg-border" />
        <h1 className="truncate text-sm font-medium text-fg">Export video</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={cn("mx-auto space-y-5 p-5 sm:py-8", status === "done" ? "max-w-5xl" : "max-w-lg")}>
        {input && <ResolutionNote config={input.config} />}

        {/* ── In progress ──────────────────────────────────────────── */}
        {inProgress && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Spinner className="text-emerald" />
              <div className="text-sm font-medium text-fg">{stageLabel}</div>
            </div>

            <ProgressBar value={status === "preparing" ? null : progress} />

            <p className="text-xs leading-relaxed text-faint">
              Export usually takes no longer than the recitation
              {estimate ? ` (${estimate})` : ""}. Rendering continues in the background if you
              switch tabs.
            </p>

            <div className="flex justify-end pt-1">
              <Button variant="ghost" size="sm" onClick={handleClose}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {/* ── Done ─────────────────────────────────────────────────── */}
        {status === "done" && resultUrl && resultBlob && (
          <ExportResult
            url={resultUrl}
            blob={resultBlob}
            fileName={fileName}
            subject={subject}
            captions={captions}
            onExportAgain={handleRenderAgain}
          />
        )}

        {/* ── Error ────────────────────────────────────────────────── */}
        {status === "error" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              <MessageText text={error || "Export failed. Select Export again to retry."} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="md" onClick={handleClose}>
                Close
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={handleRenderAgain}
                disabled={!input}
              >
                Export again
              </Button>
            </div>
          </div>
        )}

        {/* ── Idle without input (edge case) ───────────────────────── */}
        {status === "idle" && !inProgress && (
          <div className="space-y-4">
            <p className="text-sm text-muted">
              {input
                ? "Starting export…"
                : "Nothing to export. Select a recitation first."}
            </p>
            <div className="flex justify-end">
              <Button variant="ghost" size="md" onClick={handleClose}>
                Close
              </Button>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Progress bar. When `value` is null the bar is indeterminate (used during the
 * "preparing" stage before we have meaningful per-frame progress).
 */
function ProgressBar({ value }: { value: number | null }) {
  const pct = value === null ? null : Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
      {pct === null ? (
        <div className="h-full w-1/3 animate-pulse rounded-full bg-emerald/70" />
      ) : (
        <div
          className="h-full rounded-full bg-emerald transition-[width] duration-200 ease-out"
          style={{ width: `${pct}%` }}
        />
      )}
    </div>
  );
}
