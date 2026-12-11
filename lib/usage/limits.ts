import { CONTACT_EMAIL } from "@/lib/brand";

/** Minutes of audio each account can have ayahs found in, per month. */
export const FREE_AI_MINUTES = 100;

export interface AiUsage {
  usedMinutes: number;
  limitMinutes: number;
}

export function quotaMessage(remainingMinutes: number): string {
  const left =
    remainingMinutes > 0
      ? `This recording is longer than the ${remainingMinutes} free minutes of finding ayahs you have left this month.`
      : `You have used your ${FREE_AI_MINUTES} free minutes of finding ayahs this month. They renew on the 1st.`;
  return `${left} Need more? Email ${CONTACT_EMAIL}.`;
}
