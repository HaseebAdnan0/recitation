import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as issue } from "@/app/api/reviews/[id]/link/route";
import { DELETE as remove } from "@/app/api/reviews/[id]/route";
import { GET as listOwn, POST as start } from "@/app/api/reviews/route";
import { POST as approve } from "@/app/api/review/[token]/approve/route";
import { POST as comment } from "@/app/api/review/[token]/comments/route";
import { GET as view } from "@/app/api/review/[token]/route";
import { dbExecute, dbQuery } from "@/lib/db/client";
import { createUser, hasTestDatabase, useTestDatabase, type TestUser } from "@/lib/db/test-database";
import { deleteExpiredReviews } from "@/lib/review/server";
import { REVIEW_MAX_BYTES, type OwnReview, type PublicReview } from "@/lib/review/types";
import type { NextRequest } from "next/server";

let session: string | null = null;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (session ? { value: session } : undefined) }),
}));

/** Files in storage: key to size. */
const stored = new Map<string, number>();
const storage = { isDown: false };
vi.mock("@/lib/storage/r2", () => ({
  isR2Configured: () => true,
  presignUpload: async (key: string) => `put:${key}`,
  presignVideo: async (key: string) => `get:${key}`,
  objectSize: async (key: string) => stored.get(key) ?? null,
  deleteObject: async (key: string) => {
    if (storage.isDown) throw new Error("storage is down");
    stored.delete(key);
  },
  deleteObjectsOlderThan: async () => {},
}));

const as = (user: TestUser | null) => void (session = user?.session ?? null);
const post = (body: unknown) =>
  new Request("http://test.local", { method: "POST", body: JSON.stringify(body) }) as NextRequest;
const own = (id: string) => ({ params: Promise.resolve({ id }) });
const link = (token: string) => ({ params: Promise.resolve({ token }) });

async function startAs(user: TestUser | null, bytes = 1000) {
  as(user);
  const res = await start(post({ title: "Al-Fatihah", bytes }));
  return { status: res.status, ...((await res.json()) as { id: string; putUrl: string }) };
}

async function makeLink(user: TestUser): Promise<{ id: string; key: string; token: string }> {
  const { id, putUrl } = await startAs(user);
  const key = putUrl.replace("put:", "");
  stored.set(key, 1000);
  const { path } = (await (await issue(post(null), own(id))).json()) as { path: string };
  return { id, key, token: path.replace("/review/", "") };
}

async function statusOf(response: Promise<Response>) {
  return (await response).status;
}

const words = { author: "Amina", text: "Too fast here", atMs: 42_000 };

describe.skipIf(!hasTestDatabase)("review links", () => {
  let creator: TestUser;
  let stranger: TestUser;

  beforeAll(useTestDatabase);
  beforeEach(async () => {
    storage.isDown = false;
    creator = await createUser("team");
    stranger = await createUser("team");
  });

  it("needs an account with the Team plan to make one", async () => {
    expect((await startAs(null)).status).toBe(401);
    expect((await startAs(await createUser())).status).toBe(403);
    expect((await startAs(await createUser("pro"))).status).toBe(403);
    expect((await startAs(creator)).status).toBe(200);
  });

  it("refuses videos over the size limit, before and after the upload", async () => {
    expect((await startAs(creator, REVIEW_MAX_BYTES + 1)).status).toBe(413);
    const { id, putUrl } = await startAs(creator);
    expect(await statusOf(issue(post(null), own(id)))).toBe(409);
    stored.set(putUrl.replace("put:", ""), REVIEW_MAX_BYTES + 1);
    expect(await statusOf(issue(post(null), own(id)))).toBe(409);
  });

  it("limits how many links one person has, even all at once", async () => {
    as(creator);
    const statuses = await Promise.all(Array.from({ length: 24 }, async () => (await startAs(creator)).status));
    expect(statuses.filter((s) => s === 200)).toHaveLength(20);
  });

  it("shows the video to anyone with the link and nobody without it", async () => {
    const { id, key, token } = await makeLink(creator);
    as(null);
    const review = (await (await view(post(null), link(token))).json()) as PublicReview;
    expect(review).toMatchObject({ title: "Al-Fatihah", videoUrl: `get:${key}`, approvedBy: null, comments: [] });
    expect(JSON.stringify(review)).not.toContain(creator.email);
    for (const guess of [id, "", "null", `${token}x`, token.slice(1)]) {
      expect(await statusOf(view(post(null), link(guess)))).toBe(404);
      expect(await statusOf(comment(post(words), link(guess)))).toBe(404);
      expect(await statusOf(approve(post(words), link(guess)))).toBe(404);
    }
    const [row] = await dbQuery<Record<string, unknown>>("SELECT * FROM review_links WHERE id = ?", [id]);
    expect(Object.values(row)).not.toContain(token);
  });

  it("keeps managing a link to the person who made it", async () => {
    const { id, token } = await makeLink(creator);
    await comment(post(words), link(token));
    for (const [user, denied] of [[null, 401], [stranger, 404]] as const) {
      as(user);
      expect(await statusOf(remove(post(null), own(id)))).toBe(denied);
      expect(await statusOf(issue(post(null), own(id)))).toBe(denied);
    }
    as(stranger);
    expect(await (await listOwn()).json()).toEqual({ reviews: [] });
    as(creator);
    const { reviews } = (await (await listOwn()).json()) as { reviews: OwnReview[] };
    expect(reviews).toMatchObject([{ id, comments: [words] }]);
  });

  it("takes comments and the first approval without an account", async () => {
    const { token } = await makeLink(creator);
    as(null);
    expect(await statusOf(comment(post(words), link(token)))).toBe(200);
    expect(await statusOf(comment(post({ ...words, author: " " }), link(token)))).toBe(400);
    expect(await statusOf(approve(post({ author: "Amina" }), link(token)))).toBe(200);
    expect(await statusOf(approve(post({ author: "Bilal" }), link(token)))).toBe(200);
    const review = (await (await view(post(null), link(token))).json()) as PublicReview;
    expect(review).toMatchObject({ approvedBy: "Amina", comments: [words] });
  });

  it("limits comments a minute, even all at once", async () => {
    const { token } = await makeLink(creator);
    const statuses = await Promise.all(
      Array.from({ length: 15 }, () => statusOf(comment(post(words), link(token)))),
    );
    expect(statuses.filter((s) => s === 200)).toHaveLength(10);
    expect(statuses.filter((s) => s === 429)).toHaveLength(5);
  });

  it("replaces the old address with a new one, without adding days", async () => {
    const { id, token } = await makeLink(creator);
    await dbExecute("UPDATE review_links SET expires_at = UTC_TIMESTAMP() + INTERVAL 2 DAY WHERE id = ?", [id]);
    const { path } = (await (await issue(post(null), own(id))).json()) as { path: string };
    expect(await statusOf(view(post(null), link(token)))).toBe(404);
    const review = (await (await view(post(null), link(path.replace("/review/", "")))).json()) as PublicReview;
    const days = (Date.parse(review.expiresAt) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(1.9);
    expect(days).toBeLessThan(2.1);
  });

  it("lasts 14 days, then stops and loses its video and comments", async () => {
    const { id, key, token } = await makeLink(creator);
    await comment(post(words), link(token));
    const review = (await (await view(post(null), link(token))).json()) as PublicReview;
    expect((Date.parse(review.expiresAt) - Date.now()) / 86_400_000).toBeCloseTo(14, 1);

    await deleteExpiredReviews();
    expect(stored.has(key)).toBe(true);
    await dbExecute("UPDATE review_links SET expires_at = UTC_TIMESTAMP() - INTERVAL 1 SECOND WHERE id = ?", [id]);
    expect(await statusOf(view(post(null), link(token)))).toBe(404);
    expect(await statusOf(comment(post(words), link(token)))).toBe(404);
    expect(await statusOf(approve(post(words), link(token)))).toBe(404);
    await deleteExpiredReviews();
    expect(stored.has(key)).toBe(false);
    expect(await dbQuery("SELECT id FROM review_comments WHERE link_id = ?", [id])).toEqual([]);
  });

  it("stops a deleted link at once, and retries when storage was down", async () => {
    const { id, key, token } = await makeLink(creator);
    storage.isDown = true;
    as(creator);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await statusOf(remove(post(null), own(id)))).toBe(200);
    errors.mockRestore();
    expect(await statusOf(view(post(null), link(token)))).toBe(404);
    expect(await statusOf(issue(post(null), own(id)))).toBe(404);
    expect(stored.has(key)).toBe(true);
    storage.isDown = false;
    await deleteExpiredReviews();
    expect(stored.has(key)).toBe(false);
  });
});
