"use client";

import { useEffect, useRef, useState } from "react";
import { useBatchExport, type UseBatchExport } from "@/hooks/useBatchExport";
import { usePlan } from "@/hooks/usePlanConfig";
import { setItemProgress } from "@/lib/autopilot/client";
import { prepareVideos } from "@/lib/autopilot/prepare-videos";
import type { Autopilot } from "@/lib/autopilot/types";
import type { PlanItem } from "@/lib/content-plan/types";
import type { PostSubject } from "@/lib/publish/post-text";
import { messageOf } from "@/lib/request-json";

const NO_SUBJECTS = new Map<string, PostSubject>();

export interface AutopilotMaker {
  /** The autopilot whose videos are being made, or were made last. */
  autopilotId: string | null;
  isPreparing: boolean;
  error: string | null;
  batch: UseBatchExport;
  /** What each video recites, by plan item id. */
  subjects: Map<string, PostSubject>;
  make: (autopilot: Autopilot, items: PlanItem[]) => Promise<void>;
}

/** Makes an autopilot's videos in this browser, one after another, and notes each on the server. */
export function useAutopilotMaker(onMade: (itemId: string) => void): AutopilotMaker {
  const plan = usePlan();
  const batch = useBatchExport();
  const [autopilotId, setAutopilotId] = useState<string | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subjects, setSubjects] = useState(NO_SUBJECTS);
  const preparing = useRef<AbortController | null>(null);
  const noted = useRef(new Set<string>());

  useEffect(() => () => preparing.current?.abort(), []);

  useEffect(() => {
    for (const { job, status } of batch.items) {
      if (status !== "done" || noted.current.has(job.id)) continue;
      noted.current.add(job.id);
      setItemProgress(job.id, "made").then(
        () => onMade(job.id),
        (err) => setError(messageOf(err)),
      );
    }
  }, [batch.items, onMade]);

  async function make(autopilot: Autopilot, items: PlanItem[]) {
    const controller = new AbortController();
    preparing.current = controller;
    noted.current.clear();
    batch.clear();
    setAutopilotId(autopilot.id);
    setError(null);
    setIsPreparing(true);
    try {
      const prepared = await prepareVideos(autopilot, items, plan, controller.signal);
      setSubjects(prepared.subjects);
      batch.start(prepared.jobs, prepared.style, prepared.content);
    } catch (err) {
      if (!controller.signal.aborted) setError(messageOf(err));
    }
    setIsPreparing(false);
  }

  return { autopilotId, isPreparing, error, batch, subjects, make };
}
