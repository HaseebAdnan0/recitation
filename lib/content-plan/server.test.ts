import { beforeAll, describe, expect, it } from "vitest";
import { createPlanItems, deletePlanItem, readPlanItemOf, updatePlanItem } from "@/lib/content-plan/plan-items";
import {
  createPostedVideo,
  deletePostedVideo,
  listPostedVideos,
  saveNumbers,
  videosDueNumbers,
} from "@/lib/content-plan/posted-videos";
import type { NewPlanItem, NewPostedVideo } from "@/lib/content-plan/types";
import { createUser, hasTestDatabase, useTestDatabase } from "@/lib/db/test-database";

const newPlan = (projectId: string | null = null): NewPlanItem => ({
  title: "Al-Fatihah",
  passage: { surah: 1, fromAyah: 1, toAyah: 7 },
  reciter: null,
  platforms: ["instagram"],
  postAt: "2026-12-12T18:00:00.000Z",
  projectId,
  autopilotId: null,
});

const newPost = (planItemId: string | null = null): NewPostedVideo => ({
  title: "Al-Fatihah",
  passage: null,
  reciter: null,
  platform: "instagram",
  url: "https://www.instagram.com/reel/abc/",
  externalId: "123",
  durationMs: 45_000,
  planItemId,
  postedAt: "2026-12-12T18:00:00.000Z",
});

describe.skipIf(!hasTestDatabase)("planned and posted videos", () => {
  beforeAll(useTestDatabase);

  it("marks a plan as posted through its project, and as made again once the post is deleted", async () => {
    const { id: userId } = await createUser();
    const projectId = crypto.randomUUID();
    const [plan] = await createPlanItems(userId, [newPlan(projectId)]);
    const post = await createPostedVideo(userId, newPost(), projectId);
    expect(post.planItemId).toBe(plan.id);
    expect((await readPlanItemOf(userId, plan.id))?.status).toBe("posted");

    await deletePostedVideo(userId, post.id);
    expect((await readPlanItemOf(userId, plan.id))?.status).toBe("made");
  });

  it("keeps a post when its plan is deleted", async () => {
    const { id: userId } = await createUser();
    const [plan] = await createPlanItems(userId, [newPlan()]);
    await createPostedVideo(userId, newPost(plan.id), null);
    expect(await deletePlanItem(userId, plan.id)).toBe(true);
    expect(await listPostedVideos(userId)).toMatchObject([{ planItemId: null, durationMs: 45_000 }]);
  });

  it("keeps other people out", async () => {
    const [owner, stranger] = [await createUser(), await createUser()];
    const [plan] = await createPlanItems(owner.id, [newPlan()]);
    const post = await createPostedVideo(owner.id, newPost(), null);

    expect(await readPlanItemOf(stranger.id, plan.id)).toBeNull();
    await updatePlanItem(stranger.id, { ...plan, title: "Changed" });
    expect((await createPostedVideo(stranger.id, newPost(plan.id), null)).planItemId).toBeNull();
    expect(await deletePlanItem(stranger.id, plan.id)).toBe(false);
    expect(await deletePostedVideo(stranger.id, post.id)).toBe(false);
    await saveNumbers(stranger.id, post.id, { views: 9, likes: 9 });

    expect(await readPlanItemOf(owner.id, plan.id)).toMatchObject({ title: "Al-Fatihah", status: "planned" });
    expect(await listPostedVideos(owner.id)).toMatchObject([{ views: null }]);
  });

  it("reads numbers once an hour and keeps the last known ones", async () => {
    const { id: userId } = await createUser();
    const { id } = await createPostedVideo(userId, newPost(), null);
    expect(await videosDueNumbers(userId)).toEqual([{ id, externalId: "123" }]);
    await saveNumbers(userId, id, { views: 10, likes: 2 });
    await saveNumbers(userId, id, { views: null, likes: 3 });
    expect(await videosDueNumbers(userId)).toEqual([]);
    expect(await listPostedVideos(userId)).toMatchObject([{ views: 10, likes: 3 }]);
  });
});
