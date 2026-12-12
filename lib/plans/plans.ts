// What each plan includes: safe to import from client and server.

export type PlanId = "free" | "pro" | "team" | "agency";
export type PaidPlanId = Exclude<PlanId, "free">;

/** Days after a payment in which it is refunded in full. */
export const REFUND_DAYS = 14;

/** Things only some plans can do. Posting to YouTube and Instagram is never one of them. */
export type PlanFeature = "ownBranding" | "exports4k" | "bulkVideos" | "captionExport" | "shorts" | "teamSeats" | "reviewLinks" | "autopilot" | "masjidMode" | "spokenTranslation" | "channelPage" | "clientApproval" | "lectureCaptions";

export interface Plan {
  id: PlanId;
  name: string;
  /** US dollars a month. */
  monthlyPrice: number;
  /** Minutes of audio ayahs can be found in, per month. A team shares its minutes. */
  aiMinutes: number;
  /** Minutes of video that can be exported a month, or null for no limit. */
  exportMinutes: number | null;
  /** People on the plan, the owner included. */
  seats: number;
  /** Autopilots running at once. */
  autopilots: number;
  /** Social accounts a person can keep connected on each platform. */
  accountsPerPlatform: number;
  features: readonly PlanFeature[];
}

const PRO_FEATURES: readonly PlanFeature[] = ["ownBranding", "exports4k", "bulkVideos", "captionExport", "shorts", "spokenTranslation", "channelPage"];

const TEAM_FEATURES: readonly PlanFeature[] = [...PRO_FEATURES, "teamSeats", "reviewLinks", "autopilot", "masjidMode", "lectureCaptions"];

const AGENCY_FEATURES: readonly PlanFeature[] = [...TEAM_FEATURES, "clientApproval"];

/** Every plan, cheapest first. */
export const PLANS: Record<PlanId, Plan> = {
  free: { id: "free", name: "Free", monthlyPrice: 0, aiMinutes: 100, exportMinutes: 15, seats: 1, autopilots: 0, accountsPerPlatform: 1, features: [] },
  pro: {
    id: "pro",
    name: "Creator",
    monthlyPrice: 8,
    aiMinutes: 1000,
    exportMinutes: null,
    seats: 1,
    autopilots: 0,
    accountsPerPlatform: 1,
    features: PRO_FEATURES,
  },
  team: {
    id: "team",
    name: "Community",
    monthlyPrice: 20,
    aiMinutes: 3000,
    exportMinutes: null,
    seats: 5,
    autopilots: 1,
    accountsPerPlatform: 3,
    features: TEAM_FEATURES,
  },
  agency: {
    id: "agency",
    name: "Agency",
    monthlyPrice: 100,
    aiMinutes: 20_000,
    exportMinutes: null,
    seats: 20,
    autopilots: 10,
    accountsPerPlatform: 10,
    features: AGENCY_FEATURES,
  },
};

const PAID_PLANS: readonly unknown[] = Object.keys(PLANS).filter((id) => id !== "free");

export function isPaidPlan(value: unknown): value is PaidPlanId {
  return PAID_PLANS.includes(value);
}

/** The most expensive of these plans, or Free when there are none. */
export function bestPlan(plans: readonly PlanId[]): PlanId {
  return plans.reduce((best, plan) => (PLANS[plan].monthlyPrice > PLANS[best].monthlyPrice ? plan : best), "free");
}

export function planAllows(plan: PlanId, feature: PlanFeature): boolean {
  return PLANS[plan].features.includes(feature);
}

/** The cheapest plan with a feature, for saying what to upgrade to. */
export function planWith(feature: PlanFeature): Plan {
  return Object.values(PLANS).find((plan) => plan.features.includes(feature)) ?? PLANS.team;
}
