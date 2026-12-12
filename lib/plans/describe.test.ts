import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/dictionaries/en";
import { ur } from "@/lib/i18n/dictionaries/ur";
import { createTranslator } from "@/lib/i18n/translator";
import { planComparison, planPoints, planPrice } from "@/lib/plans/describe";
import { PLANS, type PlanId } from "@/lib/plans/plans";

const t = createTranslator("en", en);
const points = (plan: PlanId) => planPoints(PLANS[plan], t).map(({ label }) => label);

describe("plan descriptions", () => {
  it("lists only what a plan adds to the one before it", () => {
    expect(points("pro")).toEqual([
      "Unlimited video exports",
      "Find ayahs in 1,000 minutes of recordings a month",
      "Your own branding on videos",
      "4K videos",
      "Make many videos at once",
      "Captions export",
      "Long video to short clips",
      "Translation read aloud after each ayah",
      "A public page for your channel",
    ]);
    expect(points("free")).toContain("Export 15 minutes of video a month");
    expect(points("team")).toContain("5 people sharing the plan");
    expect(points("team")).not.toContain("Unlimited video exports");
  });

  it("says the price in words", () => {
    expect(planPrice(PLANS.pro, t)).toBe("$8 a month");
  });

  it("compares the same things in every language", () => {
    const urdu = createTranslator("ur", ur);
    const inEnglish = (value: string | boolean) => (value === urdu("plans.unlimited") ? t("plans.unlimited") : value);
    expect(planComparison(urdu).map(({ values }) => values.map(inEnglish))).toEqual(
      planComparison(t).map(({ values }) => values),
    );
  });
});
