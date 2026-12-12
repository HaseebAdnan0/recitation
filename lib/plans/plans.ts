// What each plan includes: safe to import from client and server.

export type PlanId = "free" | "pro" | "team";
export type PaidPlanId = Exclude<PlanId, "free">;

/** Days after a payment in which it is refunded in full. */
export const REFUND_DAYS = 14;

/** Things only some plans can do. Posting to YouTube and Instagram is never one of them. */
export type PlanFeature = "ownBranding" | "exports4k" | "bulkVideos" | "teamSeats" | "reviewLinks" | "autopilot";

export interface Plan {
  id: PlanId;
  name: string;
  /** US dollars a month. */
  monthlyPrice: number;
  /** Minutes of audio ayahs can be found in, per month. A team shares its minutes. */
  aiMinutes: number;
  /** People on the plan, the owner included. */
  seats: number;
  features: readonly PlanFeature[];
}

const PRO_FEATURES: readonly PlanFeature[] = ["ownBranding", "exports4k", "bulkVideos"];

export const PLANS: Record<PlanId, Plan> = {
  free: { id: "free", name: "Free", monthlyPrice: 0, aiMinutes: 100, seats: 1, features: [] },
  pro: { id: "pro", name: "Pro", monthlyPrice: 8, aiMinutes: 1000, seats: 1, features: PRO_FEATURES },
  team: {
    id: "team",
    name: "Team",
    monthlyPrice: 20,
    aiMinutes: 3000,
    seats: 5,
    features: [...PRO_FEATURES, "teamSeats", "reviewLinks", "autopilot"],
  },
};

export function isPaidPlan(value: unknown): value is PaidPlanId {
  return value === "pro" || value === "team";
}

export function planAllows(plan: PlanId, feature: PlanFeature): boolean {
  return PLANS[plan].features.includes(feature);
}

/** The cheapest plan with a feature, for saying what to upgrade to. */
export function planWith(feature: PlanFeature): Plan {
  return Object.values(PLANS).find((plan) => plan.features.includes(feature)) ?? PLANS.team;
}
