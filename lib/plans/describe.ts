// Plain words for what each plan includes, taken from the plans themselves.

import { PLANS, type Plan, type PlanFeature, type PlanId } from "@/lib/plans/plans";

const FEATURE_LABELS: Record<PlanFeature, string> = {
  ownBranding: "Your own branding on videos",
  exports4k: "4K videos",
  bulkVideos: "Make many videos at once",
  teamSeats: `${PLANS.team.seats} people sharing the plan`,
  reviewLinks: "Links for others to review a video",
  autopilot: "Autopilot: a month of videos planned for you",
};

/** The comparison shows seats as a number instead. */
const COMPARED_FEATURES = PLANS.team.features.filter((feature) => feature !== "teamSeats");

const FREE_POINTS = ["Make and download videos", "Post to YouTube and Instagram"];

export const FREE_FOR_EVERYONE =
  "Making videos, downloading them, and posting to YouTube and Instagram are free on every plan.";

export const PLAN_TAGLINES: Record<PlanId, string> = {
  free: "For making videos now and then",
  pro: "For posting every week",
  team: "For channels and teams",
};

const PLAN_ORDER = Object.values(PLANS);

/** The plan a plan builds on: the next cheaper one. */
export function planBefore({ id }: Plan): Plan | undefined {
  return PLAN_ORDER[PLAN_ORDER.findIndex((plan) => plan.id === id) - 1];
}

function minutesText({ aiMinutes }: Plan): string {
  return aiMinutes.toLocaleString("en-US");
}

/** What a plan adds to the one before it. */
export function planPoints(plan: Plan): string[] {
  const minutes = `Find ayahs in ${minutesText(plan)} minutes of recordings a month`;
  const before = planBefore(plan);
  if (!before) return [...FREE_POINTS, minutes];
  const added = plan.features.filter((feature) => !before.features.includes(feature));
  return [minutes, ...added.map((feature) => FEATURE_LABELS[feature])];
}

export interface ComparisonRow {
  label: string;
  /** One for each plan, in order. True and false show as a tick and a dash. */
  values: (string | boolean)[];
}

const forEachPlan = (label: string, value: (plan: Plan) => string | boolean): ComparisonRow => ({
  label,
  values: PLAN_ORDER.map(value),
});

export const PLAN_COMPARISON: ComparisonRow[] = [
  forEachPlan("Price a month", ({ monthlyPrice }) => `$${monthlyPrice}`),
  forEachPlan("Minutes of recordings a month", minutesText),
  forEachPlan("People", ({ seats }) => String(seats)),
  ...FREE_POINTS.map((label) => forEachPlan(label, () => true)),
  ...COMPARED_FEATURES.map((feature) => forEachPlan(FEATURE_LABELS[feature], ({ features }) => features.includes(feature))),
];

export function planPrice(plan: Plan): string {
  return `$${plan.monthlyPrice} a month`;
}
