import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/dictionaries/en";
import { ur } from "@/lib/i18n/dictionaries/ur";
import { createTranslator } from "@/lib/i18n/translator";
import { planComparison, planPoints, planPrice } from "@/lib/plans/describe";
import { PLANS } from "@/lib/plans/plans";

const t = createTranslator("en", en);

describe("plan descriptions", () => {
  it("lists only what a plan adds to the one before it", () => {
    expect(planPoints(PLANS.pro, t)).toEqual([
      "Find ayahs in 1,000 minutes of recordings a month",
      "Your own branding on videos",
      "4K videos",
      "Make many videos at once",
      "Captions on their own, for CapCut and Premiere",
      "Shorts picked from a long video",
      "Translation read aloud after each ayah",
      "A public page for your channel",
    ]);
    expect(planPoints(PLANS.team, t)).toContain("5 people sharing the plan");
  });

  it("says the price in words", () => {
    expect(planPrice(PLANS.pro, t)).toBe("$8 a month");
  });

  it("compares the same things in every language", () => {
    const values = planComparison(t).map((row) => row.values);
    expect(planComparison(createTranslator("ur", ur)).map((row) => row.values)).toEqual(values);
  });
});
