"use client";

import { useEffect, useMemo } from "react";
import { Modal, Spinner } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { ExportResult } from "@/components/publish/ExportResult";
import { useVideoExport, type ExportInput } from "@/hooks/useVideoExport";
import { formatEstimate } from "@/lib/utils";

export function ExportModal({
  open,
  onClose,
  input,
  title,
}: {
  open: boolean;
  onClose: () => void;
  input: ExportInput | null;
  /** Suggested title when publishing the video. */
  title: string;
}) {
  const { status, progress, resultUrl, resultBlob, error, start, cancel, reset } = useVideoExport();

  // Auto-start when the modal opens with a fresh input.
  useEffect(() => {
    if (open && input && status === "idle") {
      void start(input);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, input]);

  // Reset state when the modal closes so re-opening starts clean.
  useEffect(() => {
    if (!open) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const fileName = input?.fileName || "recitation.mp4";
  const estimate = useMemo(
    () => (input ? formatEstimate(input.timeline.durationMs) : ""),
    [input],
  );

  const handleClose = () => {
    if (status === "preparing" || status === "rendering" || status === "encoding") {
      cancel();
    }
    onClose();
  };

  const handleRenderAgain = () => {
    if (!input) return;
    reset();
    // start() guards against concurrent runs; reset() returns us to idle.
    void start(input);
  };

  const inProgress =
    status === "preparing" || status === "rendering" || status === "encoding";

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

  return (
    <Modal open={open} onClose={handleClose} title="Export video">
      <div className="max-h-[calc(100dvh-6rem)] space-y-5 overflow-y-auto p-5">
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
            title={title}
            onExportAgain={handleRenderAgain}
          />
        )}

        {/* ── Error ────────────────────────────────────────────────── */}
        {status === "error" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              {error || "Export failed. Select Export again to retry."}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="md" onClick={onClose}>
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
              <Button variant="ghost" size="md" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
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
