import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as remove, GET as open, PUT as save } from "@/app/api/projects/[id]/route";
import { DELETE as unshare, PUT as share } from "@/app/api/projects/[id]/share/route";
import { GET as list } from "@/app/api/projects/route";
import { createUser, endPlan, hasTestDatabase, useTestDatabase, type TestUser } from "@/lib/db/test-database";
import type { ProjectSummary } from "@/lib/projects/types";
import { acceptInvitation, inviteToTeam, leaveTeam, teamOverview } from "@/lib/team/server";

let session: string | null = null;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (session ? { value: session } : undefined) }),
}));

const as = (user: TestUser | null) => void (session = user?.session ?? null);
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const request = () => new Request("http://test.local");

async function put(user: TestUser | null, id: string, project: object, revision?: string | null) {
  as(user);
  const body = JSON.stringify({ title: "Al-Fatihah", project, revision });
  const res = await save(new Request("http://test.local", { method: "PUT", body }), context(id));
  return { status: res.status, ...((await res.json()) as { revision?: string; error?: string }) };
}

async function get(user: TestUser | null, id: string) {
  as(user);
  const res = await open(request(), context(id));
  return { status: res.status, ...((await res.json()) as { project?: unknown; revision?: string; isShared?: boolean }) };
}

async function statusOf(user: TestUser | null, route: typeof share, id: string) {
  as(user);
  return (await route(request(), context(id))).status;
}

async function listed(user: TestUser): Promise<ProjectSummary[]> {
  as(user);
  return ((await (await list()).json()) as { projects: ProjectSummary[] }).projects;
}

async function join(owner: TestUser, member: TestUser) {
  await inviteToTeam(owner, member.email);
  const [{ id }] = (await teamOverview(member)).invitations;
  await acceptInvitation(member, id);
}

describe.skipIf(!hasTestDatabase)("project access", () => {
  let owner: TestUser, author: TestUser, teammate: TestUser, stranger: TestUser, otherTeam: TestUser, invited: TestUser;
  let id: string;
  let revision: string;

  beforeAll(useTestDatabase);
  beforeEach(async () => {
    [owner, author, teammate, stranger, otherTeam, invited] = [
      await createUser("team"),
      await createUser(),
      await createUser(),
      await createUser("pro"),
      await createUser("team"),
      await createUser(),
    ];
    await join(owner, author);
    await join(owner, teammate);
    await inviteToTeam(owner, invited.email);
    id = crypto.randomUUID();
    revision = (await put(author, id, { v: 1, name: "الفاتحة" }, null)).revision!;
  });

  it("denies everyone but its owner until it is shared", async () => {
    for (const user of [owner, teammate, stranger, otherTeam]) {
      expect((await get(user, id)).status).toBe(404);
      expect((await put(user, id, { v: 2 }, revision)).status).toBe(404);
      expect((await put(user, id, { v: 2 }, null)).status).toBe(404);
      expect((await put(user, id, { v: 2 })).status).toBe(404);
      expect(await statusOf(user, remove, id)).toBe(404);
    }
    expect((await get(author, id)).project).toEqual({ v: 1, name: "الفاتحة" });
    expect((await get(null, id)).status).toBe(401);
    expect((await put(null, id, {}, revision)).status).toBe(401);
  });

  it("lets only its owner share it, and only with a team", async () => {
    expect(await statusOf(null, share, id)).toBe(401);
    expect(await statusOf(teammate, share, id)).toBe(404);
    expect(await statusOf(otherTeam, share, id)).toBe(404);
    expect(await statusOf(stranger, share, id)).toBe(403);
    expect((await get(teammate, id)).status).toBe(404);

    expect(await statusOf(author, share, id)).toBe(200);
    expect(await statusOf(author, share, id)).toBe(200);
    expect(await statusOf(teammate, unshare, id)).toBe(200);
    expect((await get(teammate, id)).status).toBe(200);
  });

  it("opens a shared project to that team alone", async () => {
    await statusOf(author, share, id);
    for (const user of [owner, teammate]) {
      expect(await get(user, id)).toMatchObject({ status: 200, isShared: true });
      expect(await listed(user)).toMatchObject([{ id, isShared: true, ownerEmail: author.email }]);
    }
    expect(await listed(author)).toMatchObject([{ id, isShared: true, ownerEmail: null }]);
    for (const user of [stranger, otherTeam, invited]) {
      expect((await get(user, id)).status).toBe(404);
      expect((await put(user, id, { v: 2 }, revision)).status).toBe(404);
      expect(await listed(user)).toEqual([]);
    }
    expect((await put(teammate, id, { v: 2 }, revision)).status).toBe(200);
    expect((await get(author, id)).project).toEqual({ v: 2 });
    expect(await statusOf(teammate, remove, id)).toBe(404);
    expect(await statusOf(owner, remove, id)).toBe(404);
  });

  it("closes again when it is unshared, a person leaves, or the plan ends", async () => {
    await statusOf(author, share, id);
    await statusOf(author, unshare, id);
    expect((await get(teammate, id)).status).toBe(404);

    await statusOf(author, share, id);
    await leaveTeam(teammate.id);
    expect((await get(teammate, id)).status).toBe(404);
    expect((await put(teammate, id, { v: 2 }, revision)).status).toBe(404);

    await join(owner, teammate);
    expect((await get(teammate, id)).status).toBe(200);
    await leaveTeam(author.id);
    expect((await get(teammate, id)).status).toBe(404);
    expect((await get(author, id)).status).toBe(200);
    await join(owner, author);
    expect((await get(teammate, id)).status).toBe(404);

    await statusOf(author, share, id);
    await endPlan(owner.id);
    expect((await get(teammate, id)).status).toBe(404);
    expect((await get(owner, id)).status).toBe(404);
    expect((await put(author, id, { v: 3 }, revision)).status).toBe(200);
  });

  it("refuses a save over someone else's, and keeps theirs", async () => {
    await statusOf(author, share, id);
    const theirs = await put(teammate, id, { v: "teammate" }, revision);
    const mine = await put(author, id, { v: "author" }, revision);
    expect(mine.status).toBe(409);
    expect(mine.error).toContain("saved somewhere else");
    expect((await put(author, id, { v: "author" }, null)).status).toBe(409);
    expect((await get(author, id)).project).toEqual({ v: "teammate" });
    expect((await put(author, id, { v: "author" }, theirs.revision)).status).toBe(200);
  });

  it("lets one of two saves at the same moment through", async () => {
    await statusOf(author, share, id);
    const results = await Promise.all(
      ["a", "b", "c", "d"].map((v) => {
        as(author);
        return put(author, id, { v }, revision);
      }),
    );
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409]);
  });

  it("accepts the same save twice, as after a lost reply", async () => {
    expect((await put(author, id, { v: 2 }, revision)).status).toBe(200);
    expect((await put(author, id, { v: 2 }, revision)).status).toBe(200);
  });

  it("does not bring back a deleted project", async () => {
    expect(await statusOf(author, remove, id)).toBe(200);
    expect((await put(author, id, { v: 2 }, revision)).status).toBe(404);
  });
});
