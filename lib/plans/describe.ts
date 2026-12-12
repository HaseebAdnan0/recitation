// Plain words for what each plan includes, taken from the plans themselves.

import type { MessageKey } from "@/lib/i18n/dictionaries/en";
import type { Translator } from "@/lib/i18n/translator";
import { PLANS, type Plan, type PlanId } from "@/lib/plans/plans";

/** The comparison shows seats and autopilots as numbers instead. */
const COMPARED_FEATURES = PLANS.agency.features.filter((feature) => feature !== "teamSeats" && feature !== "autopilot");

const FREE_POINTS: MessageKey[] = ["plans.makeVideos", "plans.post"];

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
export function planPoints(plan: Plan, t: Translator): string[] {
  const minutes = t("plans.minutes", { count: plan.aiMinutes });
  const exports =
    plan.exportMinutes === null ? t("plans.unlimitedExports") : t("plans.exportMinutes", { count: plan.exportMinutes });
  const before = planBefore(plan);
  if (!before) return [...FREE_POINTS.map((point) => t(point)), exports, minutes];
  const added = plan.features.filter((feature) => !before.features.includes(feature) && feature !== "teamSeats");
  return [
    ...(plan.exportMinutes !== before.exportMinutes ? [exports] : []),
    minutes,
    ...(plan.seats > before.seats ? [t("plans.teamSeats", { count: plan.seats })] : []),
    ...added.map((feature) => t(`plans.${feature}`)),
    ...(plan.autopilots > 1 ? [t("plans.autopilotCount", { count: plan.autopilots })] : []),
  ];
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

export function planComparison(t: Translator): ComparisonRow[] {
  return [
    forEachPlan(t("plans.priceRow"), ({ monthlyPrice }) => `$${monthlyPrice}`),
    forEachPlan(t("plans.minutesRow"), ({ aiMinutes }) => t.number(aiMinutes)),
    forEachPlan(t("plans.exportMinutesRow"), ({ exportMinutes }) =>
      exportMinutes === null ? t("plans.unlimited") : t.number(exportMinutes),
    ),
    forEachPlan(t("plans.peopleRow"), ({ seats }) => t.number(seats)),
    ...FREE_POINTS.map((point) => forEachPlan(t(point), () => true)),
    forEachPlan(t("plans.accountsRow"), ({ accountsPerPlatform }) => t.number(accountsPerPlatform)),
    ...COMPARED_FEATURES.map((feature) =>
      forEachPlan(t(`plans.${feature}`), ({ features }) => features.includes(feature)),
    ),
    forEachPlan(t("plans.autopilotsRow"), ({ autopilots }) => (autopilots > 0 ? t.number(autopilots) : false)),
  ];
}
