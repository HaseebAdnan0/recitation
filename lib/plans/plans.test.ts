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

  it("gives captions and Shorts to Pro and up", () => {
    for (const feature of ["captionExport", "shorts"] as const) {
      expect(planAllows("free", feature)).toBe(false);
      expect(planAllows("pro", feature)).toBe(true);
      expect(planAllows("agency", feature)).toBe(true);
    }
  });

  it("keeps Masjid mode for Team and up", () => {
    expect(planAllows("pro", "masjidMode")).toBe(false);
    expect(planAllows("team", "masjidMode")).toBe(true);
    expect(planAllows("agency", "masjidMode")).toBe(true);
  });

  it("starts channel pages at Pro and keeps client approval to Agency", () => {
    expect(planAllows("free", "channelPage")).toBe(false);
    expect(planAllows("pro", "channelPage")).toBe(true);
    expect(planAllows("team", "clientApproval")).toBe(false);
    expect(planAllows("agency", "clientApproval")).toBe(true);
  });

  it("allows more social accounts on team plans", () => {
    expect(Object.values(PLANS).map((plan) => plan.accountsPerPlatform)).toEqual([1, 1, 3, 10]);
  });

  it("keeps lecture captions for Team and up", () => {
    expect(planAllows("pro", "lectureCaptions")).toBe(false);
    expect(planAllows("team", "lectureCaptions")).toBe(true);
    expect(planAllows("agency", "lectureCaptions")).toBe(true);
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
