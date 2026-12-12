import { describe, expect, it } from "vitest";
import { bestPlan, isPaidPlan, planAllows, PLANS, planWith } from "@/lib/plans/plans";

describe("plans", () => {
  it("keeps paid features off the free plan", () => {
    expect(planAllows("free", "ownBranding")).toBe(false);
    expect(planAllows("pro", "ownBranding")).toBe(true);
  });

  it("gives teams everything in Pro", () => {
    expect(planAllows("team", "bulkVideos")).toBe(true);
    expect(planAllows("pro", "reviewLinks")).toBe(false);
  });

  it("allows more social accounts on team plans", () => {
    expect(Object.values(PLANS).map((plan) => plan.accountsPerPlatform)).toEqual([1, 1, 3, 10]);
  });

  it("names the cheapest plan with a feature", () => {
    expect(planWith("exports4k").id).toBe("pro");
    expect(planWith("teamSeats").id).toBe("team");
  });

  it("picks the most expensive plan held", () => {
    expect(bestPlan(["team", "agency", "pro"])).toBe("agency");
    expect(bestPlan([])).toBe("free");
  });

  it("recognizes only paid plan ids", () => {
    expect(isPaidPlan("pro")).toBe(true);
    expect(isPaidPlan("free")).toBe(false);
    expect(isPaidPlan(null)).toBe(false);
  });
});
