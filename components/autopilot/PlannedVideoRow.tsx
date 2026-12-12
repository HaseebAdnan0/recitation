"use client";

import { Button } from "@/components/ui/Button";
import type { UseBatchExport } from "@/hooks/useBatchExport";
import type { BatchItem } from "@/lib/batch/queue";
import type { VideoFile } from "@/lib/batch/video-files";
import type { PlanItem, PlanStatus } from "@/lib/content-plan/types";
import { cn } from "@/lib/utils";

const STATUS_LABELS: Record<PlanStatus, string> = { planned: "Planned", made: "Made", posted: "Posted" };

const whenOf = (iso: string) =>
  new Date(iso).toLocaleString("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

function statusOf({ status }: PlanItem, isLate: boolean, making: BatchItem | undefined): string {
  if (making?.status === "waiting") return "Waiting";
  if (making?.status === "rendering") return `${Math.round(making.progress * 100)}%`;
  if (making?.status === "failed") return "Failed";
  return isLate ? "Late" : STATUS_LABELS[status];
}

/** One video of an autopilot, with its progress while it is being made. */
export function PlannedVideoRow({
  item,
  isLate,
  making,
  batch,
  onMakeAgain,
}: {
  item: PlanItem;
  isLate: boolean;
  /** The video in the batch on this page, if it is in it. */
  making: BatchItem<VideoFile> | undefined;
  batch: Pick<UseBatchExport, "save" | "retry">;
  /** Null while nothing can be made. */
  onMakeAgain: (() => void) | null;
}) {
  const { title, postAt, status } = item;
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-fg">{title}</p>
        <p className="text-xs text-muted">{whenOf(postAt)}</p>
        {making?.error && <p className="text-xs text-red-300">{making.error}</p>}
      </div>
      <span
        className={cn(
          "shrink-0 text-xs tabular-nums",
          status !== "planned" ? "text-emerald" : isLate ? "text-gold" : "text-muted",
        )}
      >
        {statusOf(item, isLate, making)}
      </span>
      {making?.video && (
        <Button size="sm" variant="secondary" aria-label={`Save ${title}`} onClick={() => void batch.save(making)}>
          Save
        </Button>
      )}
      {(making?.status === "failed" || making?.status === "cancelled") && (
        <Button size="sm" variant="secondary" aria-label={`Retry ${title}`} onClick={() => batch.retry(item.id)}>
          Retry
        </Button>
      )}
      {!making && status === "made" && onMakeAgain && (
        <Button size="sm" variant="ghost" aria-label={`Make ${title} again`} onClick={onMakeAgain}>
          Make again
        </Button>
      )}
    </li>
  );
}
