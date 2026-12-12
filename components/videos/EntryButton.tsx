"use client";

import type { CalendarEntry } from "@/lib/content-plan/calendar";
import { PLATFORM_NAMES } from "@/lib/content-plan/post-links";
import type { PlanStatus } from "@/lib/content-plan/types";
import { cn } from "@/lib/utils";

export const STATUS_NAMES: Record<PlanStatus, string> = { planned: "Planned", made: "Made", posted: "Posted" };

const STATUS_CLASS: Record<PlanStatus, string> = {
  planned: "border-border bg-surface-2 text-fg",
  made: "border-gold/40 bg-gold/10 text-gold",
  posted: "border-emerald/40 bg-emerald/10 text-emerald",
};

const timeOf = (at: string) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** A planned or posted video on the calendar or in the list. */
export function EntryButton({
  entry,
  onOpen,
  isCompact = false,
}: {
  entry: CalendarEntry;
  onOpen: () => void;
  isCompact?: boolean;
}) {
  const { title } = entry.kind === "plan" ? entry.item : entry.video;
  const status = entry.kind === "plan" ? entry.item.status : "posted";
  const platforms = entry.kind === "plan" ? entry.item.platforms : [entry.video.platform];
  const details = [timeOf(entry.at), STATUS_NAMES[status], platforms.map((p) => PLATFORM_NAMES[p]).join(", ")].join(
    " · ",
  );
  return (
    <button
      type="button"
      onClick={onOpen}
      title={`${title}\n${details}`}
      aria-label={`${title}, ${details}`}
      className={cn(
        "block w-full rounded-lg border text-start outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-emerald/60",
        isCompact ? "px-1.5 py-1 text-xs" : "px-3 py-2.5 text-sm",
        STATUS_CLASS[status],
      )}
    >
      <span className="block truncate">{title}</span>
      <span className="block truncate text-xs text-muted">{isCompact ? timeOf(entry.at) : details}</span>
    </button>
  );
}
