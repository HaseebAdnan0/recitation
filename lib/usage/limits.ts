import { CONTACT_EMAIL } from "@/lib/brand";
import { PLANS } from "@/lib/plans/plans";

export interface AiUsage {
  usedMinutes: number;
  limitMinutes: number;
  /** The minutes belong to the user's whole team. */
  isShared: boolean;
}

export interface ExportUsage {
  usedMinutes: number;
  limitMinutes: number;
}

/** What GET /api/usage answers. */
export interface MonthlyUsage extends AiUsage {
  /** Null on a plan without a limit on exports. */
  exports: ExportUsage | null;
}

/** MessageText turns these words into a link to /pricing. */
export const PRICING_LINK_TEXT = "pricing page";

const MOST_MINUTES = Math.max(...Object.values(PLANS).map((plan) => plan.aiMinutes));

export function quotaMessage(remainingMinutes: number, limitMinutes: number, isShared = false): string {
  const who = isShared ? "Your team has" : "You have";
  const whose = isShared ? "its" : "your";
  const left =
    remainingMinutes > 0
      ? `This recording is longer than the ${remainingMinutes} minutes of finding ayahs ${who.toLowerCase()} left this month.`
      : `${who} used ${whose} ${limitMinutes} minutes of finding ayahs this month. They renew on the 1st.`;
  const more =
    limitMinutes < MOST_MINUTES
      ? `Get more on the ${PRICING_LINK_TEXT}, or email ${CONTACT_EMAIL}.`
      : `Need more? Email ${CONTACT_EMAIL}.`;
  return `${left} ${more}`;
}

export function exportQuotaMessage(remainingMinutes: number, limitMinutes: number): string {
  const left =
    remainingMinutes > 0
      ? `This video is longer than the ${remainingMinutes} ${remainingMinutes === 1 ? "minute" : "minutes"} of exported video you have left this month.`
      : `You have less than a minute left of your ${limitMinutes} minutes of exported video this month. They renew on the 1st.`;
  return `${left} Get unlimited exports on the ${PRICING_LINK_TEXT}.`;
}
