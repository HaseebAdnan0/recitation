import { bestPlan, planAllows, type PaidPlanId, type PlanId } from "@/lib/plans/plans";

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

/** Standing from the active plans a user holds, and the plan of a team they joined. */
export function resolveStanding(userId: number, held: HeldPlan[]): Standing {
  const teams = held.filter(({ plan }) => planAllows(plan, "teamSeats")).map(({ holderId }) => Number(holderId));
  // Their own team comes first, so nobody works in two teams at once.
  const teamOwnerId = teams.includes(userId) ? userId : (teams[0] ?? null);
  const counted = held.filter(({ holderId }) => teamOwnerId === null || Number(holderId) === teamOwnerId);
  return { plan: bestPlan(counted.map(({ plan }) => plan)), teamOwnerId };
}
