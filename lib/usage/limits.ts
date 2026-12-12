import { CONTACT_EMAIL } from "@/lib/brand";

export interface AiUsage {
  usedMinutes: number;
  limitMinutes: number;
}

export function quotaMessage(remainingMinutes: number, limitMinutes: number): string {
  const left =
    remainingMinutes > 0
      ? `This recording is longer than the ${remainingMinutes} minutes of finding ayahs you have left this month.`
      : `You have used your ${limitMinutes} minutes of finding ayahs this month. They renew on the 1st.`;
  return `${left} Need more? Email ${CONTACT_EMAIL}.`;
}
