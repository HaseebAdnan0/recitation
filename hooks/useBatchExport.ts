"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { BatchJob } from "@/lib/batch/jobs";
import { makeBatch, type Batch } from "@/lib/batch/make-batch";
import { isUnfinished, type BatchItem } from "@/lib/batch/queue";
import { downloadVideo, type VideoFile } from "@/lib/batch/video-files";
import type { VideoContent } from "@/lib/render/assemble-video";
import type { ExportInput } from "@/lib/render/exporter";

const NO_ITEMS: BatchItem<VideoFile>[] = [];
const noItems = () => NO_ITEMS;
const noChanges = () => () => {};

export interface UseBatchExport {
  /** Empty until a batch starts. */
  items: BatchItem<VideoFile>[];
  isRunning: boolean;
  start: (jobs: BatchJob[], style: ExportInput, content: VideoContent) => void;
  save: (item: BatchItem<VideoFile>) => Promise<void>;
  cancel: (id: string) => void;
  cancelAll: () => void;
  retry: (id: string) => void;
  /** Drop the batch and its videos. */
  clear: () => void;
}

export function useBatchExport(): UseBatchExport {
  const [batch, setBatch] = useState<Batch | null>(null);
  const items = useSyncExternalStore(batch?.subscribe ?? noChanges, batch?.getItems ?? noItems, noItems);
  const isRunning = items.some(isUnfinished);

  useEffect(() => () => batch?.dispose(), [batch]);

  useEffect(() => {
    if (!isRunning) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isRunning]);

  const start = useCallback((jobs: BatchJob[], style: ExportInput, content: VideoContent) => {
    setBatch(makeBatch(jobs, style, content));
  }, []);

  const save = useCallback(async ({ job, video }: BatchItem<VideoFile>) => {
    if (video) downloadVideo(await video.open(), job.fileName);
  }, []);

  return {
    items,
    isRunning,
    start,
    save,
    cancel: (id) => batch?.cancel(id),
    cancelAll: () => batch?.cancelAll(),
    retry: (id) => batch?.retry(id),
    clear: () => setBatch(null),
  };
}
