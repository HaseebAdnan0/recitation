import { describe, expect, it, vi } from "vitest";
import type { BatchJob } from "@/lib/batch/jobs";
import { createBatchQueue, MAX_VIDEOS_IN_MEMORY, overallProgress, type KeptVideo, type MakeOptions } from "@/lib/batch/queue";

const jobs = (...ids: string[]): BatchJob[] =>
  ids.map((id) => ({ id, label: id, fileName: `${id}.mp4`, aspectRatio: "1:1", segments: [] }));

/** A queue whose videos finish when the test says so. */
function setup(ids: string[], video: KeptVideo = { isInMemory: false }) {
  const made: Array<MakeOptions & { id: string; finish: () => void; fail: (message: string) => void }> = [];
  const onIdle = vi.fn();
  const queue = createBatchQueue<KeptVideo>(
    jobs(...ids),
    ({ id }, options) =>
      new Promise((resolve, reject) => {
        made.push({ ...options, id, finish: () => resolve({ ...video }), fail: (message) => reject(new Error(message)) });
        options.signal.addEventListener("abort", () => reject(new Error("aborted")));
      }),
    onIdle,
  );
  return { queue, made, onIdle, statuses: () => queue.getItems().map(({ status }) => status) };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("createBatchQueue", () => {
  it("makes one video at a time", async () => {
    const { made, onIdle, statuses } = setup(["a", "b"]);
    expect(statuses()).toEqual(["rendering", "waiting"]);
    made[0].finish();
    await settle();
    expect(statuses()).toEqual(["done", "rendering"]);
    expect(onIdle).not.toHaveBeenCalled();
    made[1].finish();
    await settle();
    expect(statuses()).toEqual(["done", "done"]);
    expect(onIdle).toHaveBeenCalledOnce();
  });

  it("goes on after a failure, which can be retried", async () => {
    const { queue, made, statuses } = setup(["a", "b"]);
    made[0].fail("No audio");
    await settle();
    expect(statuses()).toEqual(["failed", "rendering"]);
    expect(queue.getItems()[0].error).toBe("No audio");
    made[1].finish();
    await settle();

    queue.retry("a");
    expect(queue.getItems()[0]).toMatchObject({ status: "rendering", error: null, progress: 0 });
    made[2].finish();
    await settle();
    expect(statuses()).toEqual(["done", "done"]);
  });

  it("cancels the current video and one still waiting", async () => {
    const { queue, made, statuses } = setup(["a", "b", "c"]);
    queue.cancel("b");
    queue.cancel("a");
    await settle();
    expect(made[0].signal.aborted).toBe(true);
    expect(statuses()).toEqual(["cancelled", "cancelled", "rendering"]);
    expect(made.map(({ id }) => id)).toEqual(["a", "c"]);
  });

  it("cancels everything left but keeps what is done", async () => {
    const { queue, made, statuses } = setup(["a", "b", "c"]);
    made[0].finish();
    await settle();
    queue.cancelAll();
    await settle();
    expect(statuses()).toEqual(["done", "cancelled", "cancelled"]);
    expect(made).toHaveLength(2);
  });

  it("makes a cancelled video again when retried before it has stopped", async () => {
    const { queue, made, statuses } = setup(["a"]);
    queue.cancel("a");
    queue.retry("a");
    await settle();
    expect(made).toHaveLength(2);
    made[1].finish();
    await settle();
    expect(statuses()).toEqual(["done"]);
  });

  it("reports progress, and none from a cancelled video", async () => {
    const { queue, made } = setup(["a"]);
    made[0].onProgress({ stage: "rendering", progress: 0.5 });
    expect(queue.getItems()[0].progress).toBeCloseTo(0.5);
    queue.cancel("a");
    made[0].onProgress({ stage: "encoding", progress: 1 });
    expect(queue.getItems()[0].progress).toBe(0);
  });

  it("lets go of the oldest videos held in memory", async () => {
    const ids = Array.from({ length: MAX_VIDEOS_IN_MEMORY + 2 }, (_, i) => `v${i}`);
    const { queue, made } = setup(ids, { isInMemory: true });
    for (let i = 0; i < ids.length; i++) {
      made[i].finish();
      await settle();
    }
    const held = queue.getItems().filter(({ video }) => video).map(({ job }) => job.id);
    expect(held).toEqual(ids.slice(2));
    expect(queue.getItems().every(({ status }) => status === "done")).toBe(true);
  });

  it("keeps every video that is on disk", async () => {
    const ids = Array.from({ length: MAX_VIDEOS_IN_MEMORY + 2 }, (_, i) => `v${i}`);
    const { queue, made } = setup(ids);
    for (let i = 0; i < ids.length; i++) {
      made[i].finish();
      await settle();
    }
    expect(queue.getItems().every(({ video }) => video)).toBe(true);
  });
});

describe("overallProgress", () => {
  it("never goes back from one stage to the next", () => {
    const steps = [
      overallProgress({ stage: "preparing", progress: 0 }),
      overallProgress({ stage: "preparing", progress: 1 }),
      overallProgress({ stage: "rendering", progress: 0 }),
      overallProgress({ stage: "rendering", progress: 1 }),
      overallProgress({ stage: "encoding", progress: 1 }),
    ];
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(steps.at(-1)).toBeCloseTo(1);
  });
});
