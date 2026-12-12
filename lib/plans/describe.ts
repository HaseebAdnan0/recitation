// Plain words for what each plan includes, taken from the plans themselves.

import type { MessageKey } from "@/lib/i18n/dictionaries/en";
import type { Translator } from "@/lib/i18n/translator";
import { PLANS, type Plan, type PlanId } from "@/lib/plans/plans";
import { INSTAGRAM_APPROVED, YOUTUBE_APPROVED } from "@/lib/publish/reviews";

/** The comparison shows seats and autopilots as numbers instead. */
const COMPARED_FEATURES = PLANS.agency.features.filter((feature) => feature !== "teamSeats" && feature !== "autopilot");

/** Something a plan includes that Google or Meta has not approved yet. */
export type PointStatus = "plans.inReview" | "plans.comingSoon";

export interface PlanPoint {
  label: string;
  status?: PointStatus;
}

const FREE_POINTS: { key: MessageKey; status?: PointStatus }[] = [
  { key: "plans.makeVideos" },
  { key: "plans.postYouTube", status: YOUTUBE_APPROVED ? undefined : "plans.inReview" },
  { key: "plans.postInstagram", status: INSTAGRAM_APPROVED ? undefined : "plans.comingSoon" },
];

const PLAN_ORDER = Object.values(PLANS);

export function planName(plan: PlanId, t: Translator): string {
  return t(`plans.${plan}.name`);
}

/** The name with the word for plan, such as "Pro plan". */
export function planLabel(plan: PlanId, t: Translator): string {
  return t("plans.named", { plan: planName(plan, t) });
}

export function planTagline(plan: PlanId, t: Translator): string {
  return t(`plans.${plan}.tagline`);
}

export function planPrice(plan: Plan, t: Translator): string {
  return t("plans.price", { price: `$${plan.monthlyPrice}` });
}

/** The plan a plan builds on: the next cheaper one. */
export function planBefore({ id }: Plan): Plan | undefined {
  return PLAN_ORDER[PLAN_ORDER.findIndex((plan) => plan.id === id) - 1];
}

/** What a plan adds to the one before it. */
export function planPoints(plan: Plan, t: Translator): PlanPoint[] {
  const minutes = t("plans.minutes", { count: plan.aiMinutes });
  const exports =
    plan.exportMinutes === null ? t("plans.unlimitedExports") : t("plans.exportMinutes", { count: plan.exportMinutes });
  const before = planBefore(plan);
  if (!before) {
    return [...FREE_POINTS.map(({ key, status }) => ({ label: t(key), status })), { label: exports }, { label: minutes }];
  }
  const added = plan.features.filter((feature) => !before.features.includes(feature) && feature !== "teamSeats");
  return [
    ...(plan.exportMinutes !== before.exportMinutes ? [exports] : []),
    minutes,
    ...(plan.seats > before.seats ? [t("plans.teamSeats", { count: plan.seats })] : []),
    ...added.map((feature) => t(`plans.${feature}`)),
    ...(plan.autopilots > 1 ? [t("plans.autopilotCount", { count: plan.autopilots })] : []),
  ].map((label) => ({ label }));
}

export interface ComparisonRow {
  label: string;
  /** One for each plan, in order. True and false show as a tick and a dash. */
  values: (string | boolean)[];
  status?: PointStatus;
}

const forEachPlan = (label: string, value: (plan: Plan) => string | boolean, status?: PointStatus): ComparisonRow => ({
  label,
  values: PLAN_ORDER.map(value),
  status,
});

export function planComparison(t: Translator): ComparisonRow[] {
  return [
    forEachPlan(t("plans.priceRow"), ({ monthlyPrice }) => `$${monthlyPrice}`),
    forEachPlan(t("plans.minutesRow"), ({ aiMinutes }) => t.number(aiMinutes)),
    forEachPlan(t("plans.exportMinutesRow"), ({ exportMinutes }) =>
      exportMinutes === null ? t("plans.unlimited") : t.number(exportMinutes),
    ),
    forEachPlan(t("plans.peopleRow"), ({ seats }) => t.number(seats)),
    ...FREE_POINTS.map(({ key, status }) => forEachPlan(t(key), () => true, status)),
    forEachPlan(
      t("plans.accountsRow"),
      ({ accountsPerPlatform }) => t.number(accountsPerPlatform),
      YOUTUBE_APPROVED && INSTAGRAM_APPROVED ? undefined : "plans.comingSoon",
    ),
    ...COMPARED_FEATURES.map((feature) =>
      forEachPlan(t(`plans.${feature}`), ({ features }) => features.includes(feature)),
    ),
    forEachPlan(t("plans.autopilotsRow"), ({ autopilots }) => (autopilots > 0 ? t.number(autopilots) : false)),
  ];
}
