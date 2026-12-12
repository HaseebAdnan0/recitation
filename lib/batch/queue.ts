// ─────────────────────────────────────────────────────────────────────────
// Makes videos one after another. A video that fails is marked so and the
// rest go on. Knows nothing of rendering or saving, so it can be unit-tested.
// ─────────────────────────────────────────────────────────────────────────

import type { BatchJob } from "@/lib/batch/jobs";
import type { ExportProgress, ExportStage } from "@/lib/render/export-shared";

export type BatchStatus = "waiting" | "rendering" | "done" | "failed" | "cancelled";

/** A finished video, wherever it is kept. */
export interface KeptVideo {
  isInMemory: boolean;
}

export interface BatchItem<Video extends KeptVideo = KeptVideo> {
  job: BatchJob;
  status: BatchStatus;
  /** 0..1 over the whole video. */
  progress: number;
  error: string | null;
  /** Null until done, and again once let go to free memory. */
  video: Video | null;
}

/** Finished videos kept where they take up memory. Older ones are let go. */
export const MAX_VIDEOS_IN_MEMORY = 3;

const FAILED_MESSAGE = "This video failed. Try it again.";

/** Where each stage starts, and its share of the whole. */
const STAGES: Record<ExportStage, { from: number; share: number }> = {
  preparing: { from: 0, share: 0.1 },
  rendering: { from: 0.1, share: 0.8 },
  encoding: { from: 0.9, share: 0.1 },
};

export function overallProgress({ stage, progress }: ExportProgress): number {
  const { from, share } = STAGES[stage];
  return from + share * Math.min(1, Math.max(0, progress));
}

export function isUnfinished({ status }: BatchItem): boolean {
  return status === "waiting" || status === "rendering";
}

/** Let go of the oldest videos held in memory, past the newest few. */
export function freeMemory<Video extends KeptVideo>(items: BatchItem<Video>[], finishedIds: string[]): BatchItem<Video>[] {
  const inMemory = finishedIds.filter((id) => items.find(({ job }) => job.id === id)?.video?.isInMemory);
  const released = new Set(inMemory.slice(0, -MAX_VIDEOS_IN_MEMORY));
  return items.map((item) => (released.has(item.job.id) ? { ...item, video: null } : item));
}

export interface MakeOptions {
  signal: AbortSignal;
  onProgress: (progress: ExportProgress) => void;
}

export interface BatchQueue<Video extends KeptVideo> {
  getItems: () => BatchItem<Video>[];
  subscribe: (onChange: () => void) => () => void;
  /** Stop a video, or take it out of the line. */
  cancel: (id: string) => void;
  cancelAll: () => void;
  /** Make a video again that failed, was cancelled or was let go. */
  retry: (id: string) => void;
}

export function createBatchQueue<Video extends KeptVideo>(
  jobs: BatchJob[],
  make: (job: BatchJob, options: MakeOptions) => Promise<Video>,
  onIdle: () => void = () => {},
): BatchQueue<Video> {
  let items = jobs.map((job): BatchItem<Video> => ({ job, status: "waiting", progress: 0, error: null, video: null }));
  let finishedIds: string[] = [];
  let current: { id: string; controller: AbortController } | null = null;
  let isRunning = false;
  const listeners = new Set<() => void>();

  function setItems(next: BatchItem<Video>[]) {
    items = next;
    for (const listener of listeners) listener();
  }

  function update(id: string, patch: Partial<BatchItem<Video>>) {
    setItems(items.map((item) => (item.job.id === id ? { ...item, ...patch } : item)));
  }

  async function makeVideo(job: BatchJob) {
    const controller = new AbortController();
    const { signal } = controller;
    current = { id: job.id, controller };
    update(job.id, { status: "rendering", progress: 0, error: null, video: null });
    try {
      const video = await make(job, {
        signal,
        onProgress: (progress) => {
          if (!signal.aborted) update(job.id, { progress: overallProgress(progress) });
        },
      });
      if (signal.aborted) return;
      finishedIds = [...finishedIds.filter((id) => id !== job.id), job.id];
      update(job.id, { status: "done", progress: 1, video });
      setItems(freeMemory(items, finishedIds));
    } catch (err) {
      if (signal.aborted) return;
      update(job.id, { status: "failed", error: err instanceof Error && err.message ? err.message : FAILED_MESSAGE });
    } finally {
      current = null;
    }
  }

  async function run() {
    if (isRunning) return;
    isRunning = true;
    for (let next = nextJob(); next; next = nextJob()) await makeVideo(next);
    isRunning = false;
    onIdle();
  }

  const nextJob = () => items.find(({ status }) => status === "waiting")?.job;

  function cancelWhere(isCancelled: (item: BatchItem<Video>) => boolean) {
    const stopped = items.filter((item) => isUnfinished(item) && isCancelled(item));
    setItems(items.map((item) => (stopped.includes(item) ? { ...item, status: "cancelled", progress: 0 } : item)));
    if (stopped.some(({ job }) => job.id === current?.id)) current?.controller.abort();
  }

  void run();

  return {
    getItems: () => items,
    subscribe: (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    cancel: (id) => cancelWhere(({ job }) => job.id === id),
    cancelAll: () => cancelWhere(() => true),
    retry: (id) => {
      const item = items.find(({ job }) => job.id === id);
      if (!item || isUnfinished(item)) return;
      update(id, { status: "waiting", progress: 0, error: null, video: null });
      void run();
    },
  };
}
