import { beforeAll, describe, expect, it } from "vitest";
import { createUser, endPlan, grantPlan, hasTestDatabase, useTestDatabase, type TestUser } from "@/lib/db/test-database";
import { PLANS } from "@/lib/plans/plans";
import { planOf, standingOf } from "@/lib/plans/server";
import { acceptInvitation, declineInvitation, inviteToTeam, leaveTeam, removeSeat, teamOverview } from "@/lib/team/server";

async function invitationOf(owner: TestUser, email: string): Promise<number> {
  await inviteToTeam(owner, email);
  const seat = (await teamOverview(owner)).owned?.seats.find((s) => s.email === email);
  if (!seat) throw new Error("No seat");
  return seat.id;
}

async function join(owner: TestUser, member: TestUser): Promise<number> {
  const id = await invitationOf(owner, member.email);
  expect(await acceptInvitation(member, id)).toBe("joined");
  return id;
}

describe.skipIf(!hasTestDatabase)("teams", () => {
  beforeAll(useTestDatabase);

  it("never gives out more seats than the plan has, even all at once", async () => {
    const owner = await createUser("team");
    const outcomes = await Promise.all(
      Array.from({ length: 12 }, (_, i) => inviteToTeam(owner, `p${i}-${owner.id}@example.com`)),
    );
    expect(outcomes.filter((o) => o === "invited")).toHaveLength(PLANS.team.seats - 1);
    expect(outcomes.filter((o) => o === "full")).toHaveLength(12 - PLANS.team.seats + 1);
  });

  it("only lets Team plan holders invite", async () => {
    expect(await inviteToTeam(await createUser(), "a@example.com")).toBe("no-plan");
    expect(await inviteToTeam(await createUser("pro"), "a@example.com")).toBe("no-plan");
    const [owner, member] = [await createUser("team"), await createUser()];
    await join(owner, member);
    expect(await inviteToTeam(member, "a@example.com")).toBe("no-plan");
  });

  it("gives a member the plan only after they accept, and only while the owner has it", async () => {
    const [owner, member] = [await createUser("team"), await createUser("pro")];
    const id = await invitationOf(owner, member.email);
    expect(await planOf(member.id)).toBe("pro");
    expect((await teamOverview(member)).invitations).toEqual([{ id, ownerEmail: owner.email }]);

    await acceptInvitation(member, id);
    expect(await standingOf(member.id)).toEqual({ plan: "team", teamOwnerId: owner.id });

    await endPlan(owner.id);
    expect(await standingOf(member.id)).toEqual({ plan: "pro", teamOwnerId: null });
    expect((await teamOverview(member)).membership?.active).toBe(false);
  });

  it("keeps invitations to the person invited", async () => {
    const [owner, invited, other] = [await createUser("team"), await createUser(), await createUser()];
    const id = await invitationOf(owner, invited.email);
    expect(await acceptInvitation(other, id)).toBe("not-found");
    expect(await declineInvitation(other, id)).toBe(false);
    expect(await planOf(other.id)).toBe("free");
    expect(await declineInvitation(invited, id)).toBe(true);
    expect(await acceptInvitation(invited, id)).toBe("not-found");
  });

  it("closes invitations when the owner's plan ends", async () => {
    const [owner, invited] = [await createUser("team"), await createUser()];
    const id = await invitationOf(owner, invited.email);
    await endPlan(owner.id);
    expect((await teamOverview(invited)).invitations).toEqual([]);
    expect(await acceptInvitation(invited, id)).toBe("not-found");
  });

  it("keeps a person in one team, even when they accept two at once", async () => {
    const [first, second, member] = [await createUser("team"), await createUser("team"), await createUser()];
    const ids = [await invitationOf(first, member.email), await invitationOf(second, member.email)];
    const outcomes = await Promise.all(ids.map((id) => acceptInvitation(member, id)));
    expect(outcomes.sort()).toEqual(["in-team", "joined"]);
  });

  it("puts a person's own Team plan before one they joined", async () => {
    const [owner, member] = [await createUser("team"), await createUser()];
    await join(owner, member);
    await grantPlan(member.id, "team");
    expect(await standingOf(member.id)).toEqual({ plan: "team", teamOwnerId: member.id });
    const another = await createUser("team");
    expect(await acceptInvitation(member, await invitationOf(another, member.email))).toBe("owns-team");
  });

  it("does not pass a plan on through a member's own lapsed team", async () => {
    const [top, middle, bottom] = [await createUser("team"), await createUser("team"), await createUser()];
    await join(middle, bottom);
    await endPlan(middle.id);
    await join(top, middle);
    expect(await planOf(middle.id)).toBe("team");
    expect(await planOf(bottom.id)).toBe("free");
  });

  it("only lets the owner remove someone", async () => {
    const [owner, member, stranger] = [await createUser("team"), await createUser(), await createUser("team")];
    const id = await join(owner, member);
    expect(await removeSeat(stranger.id, id)).toBe(false);
    expect(await removeSeat(member.id, id)).toBe(false);
    expect(await planOf(member.id)).toBe("team");
    expect(await removeSeat(owner.id, id)).toBe(true);
    expect(await planOf(member.id)).toBe("free");
  });

  it("lets a member leave, which frees the seat", async () => {
    const [owner, member] = [await createUser("team"), await createUser()];
    await join(owner, member);
    expect(await leaveTeam(owner.id)).toBe(false);
    expect(await leaveTeam(member.id)).toBe(true);
    expect((await teamOverview(owner)).owned?.seats).toEqual([]);
  });

  it("limits how many invitation emails one person gets in a day", async () => {
    const [owner, invited] = [await createUser("team"), await createUser()];
    const outcomes = [];
    for (let i = 0; i < 5; i++) outcomes.push(await inviteToTeam(owner, invited.email));
    expect(outcomes).toEqual(["invited", "invited", "invited", "invited-no-email", "invited-no-email"]);
    expect((await teamOverview(owner)).owned?.seats).toHaveLength(1);
  });

  it("limits how many invitation emails one owner sends in a day", async () => {
    const owner = await createUser("team");
    let sent = 0;
    for (let i = 0; i < 25; i++) {
      const email = `churn${i}-${owner.id}@example.com`;
      if ((await inviteToTeam(owner, email)) === "invited") sent += 1;
      const seat = (await teamOverview(owner)).owned?.seats[0];
      if (seat) await removeSeat(owner.id, seat.id);
    }
    expect(sent).toBe(20);
  });
});
