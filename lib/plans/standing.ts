import type { PaidPlanId, PlanId } from "@/lib/plans/plans";

export interface Standing {
  /** The plan whose features and limits apply. */
  plan: PlanId;
  /** Owner of the team the user works in, themselves included. Null outside an active team. */
  teamOwnerId: number | null;
}

export interface HeldPlan {
  holderId: number;
  plan: PaidPlanId;
}

/** Standing from the active plans a user holds, and the Team plan of a team they joined. */
export function resolveStanding(userId: number, held: HeldPlan[]): Standing {
  const teams = held.filter(({ plan }) => plan === "team").map(({ holderId }) => Number(holderId));
  // Their own team comes first, so nobody works in two teams at once.
  if (teams.includes(userId)) return { plan: "team", teamOwnerId: userId };
  if (teams.length > 0) return { plan: "team", teamOwnerId: teams[0] };
  return { plan: held.length > 0 ? "pro" : "free", teamOwnerId: null };
}
