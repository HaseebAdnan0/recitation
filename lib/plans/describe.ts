// Plain words for what each plan includes, taken from the plans themselves.

import { PLANS, type Plan, type PlanFeature } from "@/lib/plans/plans";

const FEATURE_LABELS: Record<PlanFeature, string> = {
  ownBranding: "Your own branding on videos",
  exports4k: "4K videos",
  bulkVideos: "Make many videos at once",
  teamSeats: `${PLANS.team.seats} people sharing the plan`,
  reviewLinks: "Links for others to review a video",
};

export const FREE_FOR_EVERYONE =
  "Making videos, downloading them, and posting to YouTube and Instagram are free on every plan.";

export function planPoints(plan: Plan): string[] {
  const minutes = `Find ayahs in ${plan.aiMinutes.toLocaleString("en-US")} minutes of recordings a month`;
  return [minutes, ...plan.features.map((feature) => FEATURE_LABELS[feature])];
}

export function planPrice(plan: Plan): string {
  return `$${plan.monthlyPrice} a month`;
}
