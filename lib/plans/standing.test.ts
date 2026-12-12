import { describe, expect, it } from "vitest";
import { resolveStanding } from "@/lib/plans/standing";

describe("resolveStanding", () => {
  it("uses the plan of the team someone works in", () => {
    const held = [{ holderId: 1, plan: "pro" as const }, { holderId: 2, plan: "agency" as const }];
    expect(resolveStanding(1, held)).toEqual({ plan: "agency", teamOwnerId: 2 });
  });

  it("is free without any plan", () => {
    expect(resolveStanding(1, [])).toEqual({ plan: "free", teamOwnerId: null });
  });

  it("keeps Pro outside a team", () => {
    expect(resolveStanding(1, [{ holderId: 1, plan: "pro" }])).toEqual({ plan: "pro", teamOwnerId: null });
  });

  it("puts a joined team before the person's own Pro", () => {
    const held = [{ holderId: 1, plan: "pro" as const }, { holderId: 2, plan: "team" as const }];
    expect(resolveStanding(1, held)).toEqual({ plan: "team", teamOwnerId: 2 });
  });

  it("puts the person's own team before a joined one", () => {
    const held = [{ holderId: 2, plan: "team" as const }, { holderId: 1, plan: "team" as const }];
    expect(resolveStanding(1, held)).toEqual({ plan: "team", teamOwnerId: 1 });
  });
});
