"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Field, FIELD_CLASS, FormError } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { STATUS_NAMES } from "@/components/videos/EntryButton";
import { SubjectFields } from "@/components/videos/SubjectFields";
import { toLocalInput } from "@/lib/content-plan/calendar";
import { addPlanItem, changePlanItem, deletePlanItem, type PlanInput } from "@/lib/content-plan/client";
import { PLATFORM_NAMES } from "@/lib/content-plan/post-links";
import { startPlannedVideo } from "@/lib/content-plan/start-video";
import {
  PLAN_STATUSES,
  POST_PLATFORMS,
  type PlanItem,
  type PlanStatus,
  type PostPlatform,
} from "@/lib/content-plan/types";
import { messageOf } from "@/lib/request-json";
import { cn } from "@/lib/utils";

const DEFAULT_TIME = "18:00";

const emptyPlan = (day: string): PlanInput => ({
  title: "",
  passage: null,
  reciter: null,
  platforms: ["youtube", "instagram"],
  postAt: new Date(`${day}T${DEFAULT_TIME}`).toISOString(),
  projectId: null,
});

/** Plan a video, or change one that is planned. */
export function PlanItemDialog({
  item,
  day,
  onClose,
  onDone,
  onMarkPosted,
}: {
  /** Null plans a new video. */
  item: PlanItem | null;
  day: string;
  onClose: () => void;
  onDone: () => void;
  onMarkPosted: (item: PlanItem) => void;
}) {
  const router = useRouter();
  const [plan, setPlan] = useState<PlanInput>(() => item ?? emptyPlan(day));
  const [postAt, setPostAt] = useState(() => toLocalInput(plan.postAt));
  const [status, setStatus] = useState<PlanStatus>(item?.status ?? "planned");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const edit = (change: Partial<PlanInput>) => setPlan((current) => ({ ...current, ...change }));

  function togglePlatform(platform: PostPlatform) {
    const { platforms } = plan;
    const isChosen = platforms.includes(platform);
    edit({ platforms: isChosen ? platforms.filter((p) => p !== platform) : [...platforms, platform] });
  }

  async function run(action: () => Promise<unknown>, next: () => void) {
    setIsBusy(true);
    setError(null);
    try {
      await action();
      next();
    } catch (err) {
      setError(messageOf(err));
      setIsBusy(false);
    }
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (plan.platforms.length === 0) return setError("Choose a platform.");
    const changes = { ...plan, postAt: new Date(postAt).toISOString() };
    void run(() => (item ? changePlanItem(item.id, { ...changes, status }) : addPlanItem(changes)), onDone);
  }

  function remove(planned: PlanItem) {
    if (!window.confirm(`Delete "${planned.title}" from your plan?`)) return;
    void run(() => deletePlanItem(planned.id), onDone);
  }

  function openInStudio(planned: PlanItem) {
    if (planned.projectId) return router.push(`/studio?project=${planned.projectId}`);
    void run(
      () => startPlannedVideo(planned),
      () => router.push("/studio"),
    );
  }

  return (
    <Modal open onClose={onClose} title={item ? "Planned video" : "Plan video"}>
      <form onSubmit={save} className="max-h-[75vh] space-y-3 overflow-y-auto p-5">
        <SubjectFields subject={plan} onChange={edit} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Post at">
            <input
              type="datetime-local"
              value={postAt}
              onChange={(e) => setPostAt(e.target.value)}
              required
              className={FIELD_CLASS}
            />
          </Field>
          {item && (
            <Field label="Status">
              <select value={status} onChange={(e) => setStatus(e.target.value as PlanStatus)} className={FIELD_CLASS}>
                {PLAN_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {STATUS_NAMES[value]}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Platforms">
          {POST_PLATFORMS.map((platform) => {
            const isChosen = plan.platforms.includes(platform);
            return (
              <button
                key={platform}
                type="button"
                aria-pressed={isChosen}
                onClick={() => togglePlatform(platform)}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-emerald/60",
                  isChosen ? "border-emerald/60 bg-emerald/10 text-emerald" : "border-border text-muted hover:text-fg",
                )}
              >
                {PLATFORM_NAMES[platform]}
              </button>
            );
          })}
        </div>
        {error && <FormError>{error}</FormError>}
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          {item && (
            <>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isBusy}
                onClick={() => remove(item)}
                className="me-auto"
              >
                Delete
              </Button>
              {(item.projectId || item.passage) && (
                <Button type="button" size="sm" disabled={isBusy} onClick={() => openInStudio(item)}>
                  Open in Studio
                </Button>
              )}
              <Button type="button" size="sm" disabled={isBusy} onClick={() => onMarkPosted(item)}>
                Mark as posted
              </Button>
            </>
          )}
          <Button type="submit" size="sm" variant="primary" disabled={isBusy}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
