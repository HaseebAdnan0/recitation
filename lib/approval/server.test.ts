import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as decide } from "@/app/api/approval/[token]/decisions/route";
import { GET as view } from "@/app/api/approval/[token]/route";
import { POST as renew } from "@/app/api/approvals/[id]/link/route";
import { DELETE as remove } from "@/app/api/approvals/[id]/route";
import { GET as listOwn, POST as create } from "@/app/api/approvals/route";
import { PUT as setVideo } from "@/app/api/approvals/videos/route";
import type { OwnApproval, PublicApproval } from "@/lib/approval/types";
import { createPlanItems } from "@/lib/content-plan/plan-items";
import { dbExecute, dbQuery } from "@/lib/db/client";
import { createUser, endPlan, hasTestDatabase, useTestDatabase, type TestUser } from "@/lib/db/test-database";

let session: string | null = null;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (session ? { value: session } : undefined) }),
}));
vi.mock("@/lib/storage/r2", () => ({
  isR2Configured: () => true,
  presignVideo: async (key: string) => `get:${key}`,
}));

const JANUARY = {
  title: "January",
  month: "2027-01",
  startsAt: "2027-01-01T00:00:00.000Z",
  endsAt: "2027-02-01T00:00:00.000Z",
};
const as = (user: TestUser | null) => void (session = user?.session ?? null);
const send = (body: unknown) => new Request("http://test.local", { method: "POST", body: JSON.stringify(body) });
const own = (id: string) => ({ params: Promise.resolve({ id }) });
const link = (token: string) => ({ params: Promise.resolve({ token }) });
const statusOf = async (response: Promise<Response>) => (await response).status;
const read = async <T>(response: Promise<Response>) => (await (await response).json()) as T;

async function plan(user: TestUser, title: string, postAt: string): Promise<string> {
  const subject = { title, passage: { surah: 1, fromAyah: 1, toAyah: 7 }, reciter: null };
  const [item] = await createPlanItems(user.id, [
    { ...subject, platforms: ["youtube"], postAt, projectId: null, autopilotId: null },
  ]);
  return item.id;
}

async function makeLink(user: TestUser): Promise<{ id: string; token: string }> {
  as(user);
  const { id, path } = await read<{ id: string; path: string }>(create(send(JANUARY)));
  return { id, token: path.replace("/approval/", "") };
}

describe.skipIf(!hasTestDatabase)("approval links", () => {
  let agency: TestUser;
  let stranger: TestUser;
  let itemId: string;
  const approved = () => ({ itemId, author: "Amina", decision: "approved", comment: "" });

  beforeAll(useTestDatabase);
  beforeEach(async () => {
    agency = await createUser("agency");
    stranger = await createUser("agency");
    itemId = await plan(agency, "Al-Fatihah", "2027-01-10T10:00:00.000Z");
  });

  it("needs the Agency plan to make one", async () => {
    for (const [user, status] of [[null, 401], [await createUser("team"), 403], [agency, 200]] as const) {
      as(user);
      expect(await statusOf(create(send(JANUARY)))).toBe(status);
    }
  });

  it("shows only that month's videos, and nothing about the owner", async () => {
    const otherMonth = await plan(agency, "February", "2027-02-01T00:00:00.000Z");
    await plan(stranger, "Not mine", "2027-01-10T10:00:00.000Z");
    const { id, token } = await makeLink(agency);
    as(null);
    const approval = await read<PublicApproval>(view(send(null), link(token)));
    expect(approval.items.map((item) => item.title)).toEqual(["Al-Fatihah"]);
    expect(JSON.stringify(approval)).not.toContain(agency.email);
    expect(await statusOf(decide(send({ ...approved(), itemId: otherMonth }), link(token)))).toBe(404);
    for (const guess of [id, "", `${token}x`]) {
      expect(await statusOf(view(send(null), link(guess)))).toBe(404);
      expect(await statusOf(decide(send(approved()), link(guess)))).toBe(404);
    }
    const [row] = await dbQuery<Record<string, unknown>>("SELECT * FROM approval_links WHERE id = ?", [id]);
    expect(Object.values(row)).not.toContain(token);
  });

  it("shows the owner every decision, and strangers none", async () => {
    const { id, token } = await makeLink(agency);
    as(null);
    expect(await statusOf(decide(send({ ...approved(), decision: "changes", comment: "Slower" }), link(token)))).toBe(200);
    expect(await statusOf(decide(send(approved()), link(token)))).toBe(200);
    as(stranger);
    expect(await read(listOwn())).toEqual({ approvals: [] });
    expect(await statusOf(remove(send(null), own(id)))).toBe(404);
    expect(await statusOf(renew(send(null), own(id)))).toBe(404);
    as(agency);
    const { approvals } = await read<{ approvals: OwnApproval[] }>(listOwn());
    expect(approvals[0].items[0].decisions.map(({ decision }) => decision)).toEqual(["changes", "approved"]);
  });

  it("shows a review video only when both belong to the owner", async () => {
    const { token } = await makeLink(agency);
    const addReview = async (user: TestUser) => {
      const id = crypto.randomUUID();
      await dbExecute(
        `INSERT INTO review_links (id, user_id, token_hash, title, video_key, expires_at)
         VALUES (?, ?, ?, 'Video', 'reviews/a.mp4', UTC_TIMESTAMP() + INTERVAL 1 DAY)`,
        [id, user.id, id],
      );
      return id;
    };
    expect(await statusOf(setVideo(send({ itemId, reviewId: await addReview(stranger) })))).toBe(404);
    expect(await statusOf(setVideo(send({ itemId, reviewId: await addReview(agency) })))).toBe(200);
    const approval = await read<PublicApproval>(view(send(null), link(token)));
    expect(approval.items[0].videoUrl).toBe("get:reviews/a.mp4");
  });

  it("stops when renewed, deleted, ended or after a downgrade", async () => {
    const renewed = await makeLink(agency);
    await renew(send(null), own(renewed.id));
    const deleted = await makeLink(agency);
    await remove(send(null), own(deleted.id));
    const ended = await makeLink(agency);
    await dbExecute("UPDATE approval_links SET expires_at = UTC_TIMESTAMP() WHERE id = ?", [ended.id]);
    for (const { token } of [renewed, deleted, ended]) expect(await statusOf(view(send(null), link(token)))).toBe(404);

    const { token } = await makeLink(agency);
    expect(await statusOf(view(send(null), link(token)))).toBe(200);
    await endPlan(agency.id);
    expect(await statusOf(view(send(null), link(token)))).toBe(404);
    expect(await statusOf(decide(send(approved()), link(token)))).toBe(404);
  });

  it("limits decisions a minute, even all at once", async () => {
    const { token } = await makeLink(agency);
    const statuses = await Promise.all(Array.from({ length: 35 }, () => statusOf(decide(send(approved()), link(token)))));
    expect(statuses.filter((status) => status === 200)).toHaveLength(30);
  });
});
