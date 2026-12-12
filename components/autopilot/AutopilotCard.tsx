"use client";

import { useState } from "react";
import { PlannedVideoRow } from "@/components/autopilot/PlannedVideoRow";
import { YouTubeUploads } from "@/components/autopilot/YouTubeUploads";
import { FormError } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import type { AutopilotMaker } from "@/hooks/useAutopilotMaker";
import { deleteAutopilot, pauseAutopilot, planNextMonth, resumeAutopilot } from "@/lib/autopilot/client";
import { WEEKDAY_NAMES } from "@/lib/autopilot/labels";
import { canPlanNextMonth } from "@/lib/autopilot/schedule";
import { autopilotTitle, reciterName, type Autopilot } from "@/lib/autopilot/types";
import type { PlanItem } from "@/lib/content-plan/types";
import { YOUTUBE_APPROVED } from "@/lib/publish/reviews";

const countOf = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

interface AutopilotCardProps {
  autopilot: Autopilot;
  /** False once the plan with Autopilot has ended. It can still be deleted. */
  isAllowed: boolean;
  isBusy: boolean;
  maker: AutopilotMaker;
  onChange: (action: () => Promise<unknown>) => Promise<void>;
  onPosted: (itemId: string) => void;
}

/** One autopilot: its videos, making them, and pausing or deleting it. */
export function AutopilotCard({ autopilot, isAllowed, isBusy, maker, onChange, onPosted }: AutopilotCardProps) {
  const { id, items, isPaused, plannedUntil, weekdays, reciterId } = autopilot;
  const [openedAt] = useState(() => new Date());
  const { batch } = maker;
  const isOwnBatch = maker.autopilotId === id;
  const batchItems = isOwnBatch ? batch.items : [];
  const isMakingAny = maker.isPreparing || batch.isRunning;
  const isMaking = isOwnBatch && isMakingAny;

  const isLate = (item: PlanItem) => item.status === "planned" && new Date(item.postAt) <= openedAt;
  const late = items.filter(isLate);
  const toMake = items.filter((item) => item.status === "planned" && !isLate(item));
  const canWork = isAllowed && !isPaused;
  const canMake = canWork && !isBusy && !isMakingAny;

  function remove() {
    if (!window.confirm("Delete this autopilot and its planned videos? Videos you made stay in your plan.")) return;
    void onChange(() => deleteAutopilot(id));
  }

  return (
    <article className="space-y-4 rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-medium text-fg">
            {autopilotTitle(autopilot)}
            {isPaused && <span className="text-gold"> · Paused</span>}
          </h2>
          <p className="text-xs text-muted">
            {reciterName(reciterId)} · {weekdays.map((day) => WEEKDAY_NAMES[day]).join(", ")}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          {isAllowed && (
            <Button
              size="sm"
              variant="ghost"
              disabled={isBusy || isMaking}
              onClick={() => void onChange(() => (isPaused ? resumeAutopilot(id) : pauseAutopilot(id)))}
            >
              {isPaused ? "Resume" : "Pause"}
            </Button>
          )}
          <Button size="sm" variant="ghost" disabled={isBusy || isMaking} onClick={remove}>
            Delete
          </Button>
        </div>
      </div>

      {canWork && (
        <div className="flex flex-wrap items-center gap-2">
          {isMaking && (
            <>
              <Button size="sm" variant="secondary" disabled={maker.isPreparing} onClick={batch.cancelAll}>
                {maker.isPreparing ? "Getting ready…" : "Stop"}
              </Button>
              <span className="text-xs text-muted">Keep this page open.</span>
            </>
          )}
          {!isMaking && toMake.length > 0 && (
            <Button size="sm" variant="primary" disabled={!canMake} onClick={() => void maker.make(autopilot, toMake)}>
              Make {countOf(toMake.length, "video")}
            </Button>
          )}
          {late.length > 0 && (
            <Button
              size="sm"
              variant="secondary"
              disabled={isBusy || isMaking}
              onClick={() => void onChange(() => resumeAutopilot(id))}
            >
              Move {countOf(late.length, "late video")}
            </Button>
          )}
          {canPlanNextMonth(plannedUntil, openedAt) && (
            <Button
              size="sm"
              variant="secondary"
              disabled={isBusy || isMaking}
              onClick={() => void onChange(() => planNextMonth(id))}
            >
              Plan next month
            </Button>
          )}
        </div>
      )}
      {isOwnBatch && maker.error && <FormError>{maker.error}</FormError>}

      {canWork && YOUTUBE_APPROVED && <YouTubeUploads items={items} batchItems={batchItems} subjects={maker.subjects} onPosted={onPosted} />}

      <ul className="max-h-[60dvh] divide-y divide-border overflow-y-auto">
        {items.map((item) => (
          <PlannedVideoRow
            key={item.id}
            item={item}
            isLate={isLate(item)}
            making={batchItems.find(({ job }) => job.id === item.id)}
            batch={batch}
            onMakeAgain={canMake ? () => void maker.make(autopilot, [item]) : null}
          />
        ))}
      </ul>
    </article>
  );
}
