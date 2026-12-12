import { CONTACT_EMAIL } from "@/lib/brand";
import { PLANS } from "@/lib/plans/plans";

export interface AiUsage {
  usedMinutes: number;
  limitMinutes: number;
}

/** MessageText turns these words into a link to /pricing. */
export const PRICING_LINK_TEXT = "pricing page";

const MOST_MINUTES = Math.max(...Object.values(PLANS).map((plan) => plan.aiMinutes));

export function quotaMessage(remainingMinutes: number, limitMinutes: number): string {
  const left =
    remainingMinutes > 0
      ? `This recording is longer than the ${remainingMinutes} minutes of finding ayahs you have left this month.`
      : `You have used your ${limitMinutes} minutes of finding ayahs this month. They renew on the 1st.`;
  const more =
    limitMinutes < MOST_MINUTES
      ? `Get more on the ${PRICING_LINK_TEXT}, or email ${CONTACT_EMAIL}.`
      : `Need more? Email ${CONTACT_EMAIL}.`;
  return `${left} ${more}`;
}
