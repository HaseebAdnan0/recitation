import { beforeAll, describe, expect, it } from "vitest";
import { createUser, endPlan, hasTestDatabase, useTestDatabase, type TestUser } from "@/lib/db/test-database";
import { PLANS } from "@/lib/plans/plans";
import { acceptInvitation, inviteToTeam, leaveTeam, teamOverview } from "@/lib/team/server";
import { aiUsage, reserveAiTime } from "@/lib/usage/server";

const MINUTE = 60;

async function join(owner: TestUser, member: TestUser) {
  await inviteToTeam(owner, member.email);
  const [{ id }] = (await teamOverview(member)).invitations;
  await acceptInvitation(member, id);
}

describe.skipIf(!hasTestDatabase)("shared AI minutes", () => {
  beforeAll(useTestDatabase);

  it("counts everyone in a team against one total, never past it", async () => {
    const [owner, a, b] = [await createUser("team"), await createUser(), await createUser()];
    await join(owner, a);
    await join(owner, b);
    const each = (PLANS.team.aiMinutes / 10) * MINUTE;
    const results = await Promise.all(
      Array.from({ length: 15 }, (_, i) => reserveAiTime([owner, a, b][i % 3].id, each)),
    );
    expect(results.filter(({ ok }) => ok)).toHaveLength(10);
    const full = { usedMinutes: PLANS.team.aiMinutes, limitMinutes: PLANS.team.aiMinutes, isShared: true };
    for (const { id } of [owner, a, b]) expect(await aiUsage(id)).toEqual(full);
  });

  it("refunds where the time was counted, even after the person left", async () => {
    const [owner, member] = [await createUser("team"), await createUser()];
    await reserveAiTime(member.id, 30 * MINUTE);
    await join(owner, member);
    const reservation = await reserveAiTime(member.id, 50 * MINUTE);
    expect((await aiUsage(owner.id)).usedMinutes).toBe(50);

    await leaveTeam(member.id);
    expect(await aiUsage(member.id)).toEqual({ usedMinutes: 30, limitMinutes: PLANS.free.aiMinutes, isShared: false });
    if (reservation.ok) await reservation.refund();
    expect((await aiUsage(owner.id)).usedMinutes).toBe(0);
    expect((await aiUsage(member.id)).usedMinutes).toBe(30);
  });

  it("goes back to the person's own minutes when the team's plan ends", async () => {
    const [owner, member] = [await createUser("team"), await createUser()];
    await join(owner, member);
    await reserveAiTime(member.id, 500 * MINUTE);
    await endPlan(owner.id);
    expect(await aiUsage(member.id)).toEqual({ usedMinutes: 0, limitMinutes: PLANS.free.aiMinutes, isShared: false });
    expect((await reserveAiTime(member.id, 101 * MINUTE)).ok).toBe(false);
  });
});
