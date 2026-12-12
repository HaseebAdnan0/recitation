import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as remove, PATCH as change } from "@/app/api/autopilot/[id]/route";
import { POST as planNext } from "@/app/api/autopilot/[id]/plan/route";
import { PATCH as note } from "@/app/api/autopilot/items/[id]/route";
import { GET as list, POST as create } from "@/app/api/autopilot/route";
import type { Autopilot, AutopilotInput } from "@/lib/autopilot/types";
import { dbExecute, dbQuery } from "@/lib/db/client";
import { acceptInvitation, inviteToTeam, teamOverview } from "@/lib/team/server";
import { createUser, endPlan, grantPlan, hasTestDatabase, useTestDatabase, type TestUser } from "@/lib/db/test-database";
import { NextRequest } from "next/server";

let session: string | null = null;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (session ? { value: session } : undefined) }),
}));

const INPUT: AutopilotInput = {
  reciterId: 7,
  projectId: null,
  passageSet: "last-ten",
  surah: null,
  maxAyahs: 10,
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  time: "18:00",
  timeZone: "Asia/Karachi",
  platforms: ["youtube", "instagram"],
};

const as = (user: TestUser) => void (session = user.session);
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const request = (method: string, body?: unknown) =>
  new NextRequest("http://test.local", { method, body: body === undefined ? undefined : JSON.stringify(body) });

async function listed(user: TestUser): Promise<Autopilot[]> {
  as(user);
  return ((await (await list()).json()) as { autopilots: Autopilot[] }).autopilots;
}

const ageItems = (id: string) =>
  dbExecute("UPDATE plan_items SET post_at = post_at - INTERVAL 10 DAY WHERE autopilot_id = ?", [id]);

describe.skipIf(!hasTestDatabase)("autopilot", () => {
  let owner: TestUser, other: TestUser;
  let autopilot: Autopilot;

  beforeAll(useTestDatabase);
  beforeEach(async () => {
    [owner, other] = [await createUser("team"), await createUser("team")];
    as(owner);
    expect((await create(request("POST", INPUT))).status).toBe(200);
    [autopilot] = await listed(owner);
  });

  it("plans a month and repeats a passage only once the set runs out", () => {
    expect(autopilot).toMatchObject({ ...INPUT, isPaused: false });
    expect(autopilot.items).toHaveLength(30);
    expect(autopilot.items.every(({ postAt }) => postAt.endsWith("T13:00:00.000Z"))).toBe(true);
    expect(new Set(autopilot.items.slice(0, 10).map(({ title }) => title)).size).toBe(10);
  });

  it("refuses everyone without the Team plan", async () => {
    const pro = await createUser("pro");
    as(pro);
    expect((await create(request("POST", INPUT))).status).toBe(403);

    await endPlan(owner.id);
    as(owner);
    expect((await create(request("POST", INPUT))).status).toBe(403);
    expect((await change(request("PATCH", { paused: true }), context(autopilot.id))).status).toBe(403);
    expect((await planNext(request("POST"), context(autopilot.id))).status).toBe(403);
    expect((await remove(request("DELETE"), context(autopilot.id))).status).toBe(200);
  });

  it("keeps to the number of autopilots the plan has, a team's counted together", async () => {
    const member = await createUser();
    await inviteToTeam(owner, member.email);
    const [{ id: invitation }] = (await teamOverview(member)).invitations;
    await acceptInvitation(member, invitation);
    for (const user of [owner, member]) {
      as(user);
      const refused = await create(request("POST", INPUT));
      expect(refused.status).toBe(409);
      expect(((await refused.json()) as { error: string }).error).toContain("Community plan has 1 autopilot.");
    }

    await grantPlan(owner.id, "agency");
    as(member);
    const attempts = await Promise.all(Array.from({ length: 12 }, () => create(request("POST", INPUT))));
    expect(attempts.filter(({ status }) => status === 200)).toHaveLength(9);

    await grantPlan(owner.id, "team");
    as(owner);
    expect((await change(request("PATCH", { paused: false }), context(autopilot.id))).status).toBe(409);
  });

  it("refuses choices that are not allowed", async () => {
    for (const patch of [{ reciterId: 99 }, { weekdays: [] }, { time: "25:00" }, { timeZone: "Mars/Olympus" }, { platforms: ["x"] }]) {
      expect((await create(request("POST", { ...INPUT, ...patch }))).status).toBe(400);
    }
    expect((await create(request("POST", { ...INPUT, projectId: crypto.randomUUID() }))).status).toBe(404);
  });

  it("is out of reach of other people", async () => {
    as(other);
    expect((await change(request("PATCH", { paused: true }), context(autopilot.id))).status).toBe(404);
    expect((await remove(request("DELETE"), context(autopilot.id))).status).toBe(404);
    await note(request("PATCH", { status: "made" }), context(autopilot.items[0].id));
    expect(await listed(owner)).toEqual([autopilot]);
  });

  it("deletes only the videos still planned", async () => {
    const [made] = autopilot.items;
    await note(request("PATCH", { status: "made" }), context(made.id));
    expect((await remove(request("DELETE"), context(autopilot.id))).status).toBe(200);
    expect(await dbQuery("SELECT id, status FROM plan_items WHERE user_id = ?", [owner.id])).toEqual([
      { id: made.id, status: "made" },
    ]);
  });

  it("moves late videos when it resumes", async () => {
    await change(request("PATCH", { paused: true }), context(autopilot.id));
    await ageItems(autopilot.id);
    expect((await listed(owner))[0].isPaused).toBe(true);
    as(owner);
    expect((await change(request("PATCH", { paused: false }), context(autopilot.id))).status).toBe(200);
    const [resumed] = await listed(owner);
    const times = resumed.items.map(({ postAt }) => postAt);
    expect(resumed.isPaused).toBe(false);
    expect(new Set(times).size).toBe(30);
    expect(times.every((postAt) => new Date(postAt) > new Date())).toBe(true);
  });

  it("plans the next month once, and only near the end of this one", async () => {
    expect((await planNext(request("POST"), context(autopilot.id))).status).toBe(409);
    await dbExecute("UPDATE autopilots SET planned_until = UTC_TIMESTAMP() WHERE id = ?", [autopilot.id]);
    const attempts = await Promise.all([1, 2].map(() => planNext(request("POST"), context(autopilot.id))));
    expect(attempts.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect((await listed(owner))[0].items).toHaveLength(60);
  });
});
