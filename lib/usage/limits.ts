import { CONTACT_EMAIL } from "@/lib/brand";

export interface AiUsage {
  usedMinutes: number;
  limitMinutes: number;
  /** The minutes belong to the user's whole team. */
  isShared: boolean;
}

export function quotaMessage(remainingMinutes: number, limitMinutes: number, isShared = false): string {
  const who = isShared ? "Your team has" : "You have";
  const whose = isShared ? "its" : "your";
  const left =
    remainingMinutes > 0
      ? `This recording is longer than the ${remainingMinutes} minutes of finding ayahs ${who.toLowerCase()} left this month.`
      : `${who} used ${whose} ${limitMinutes} minutes of finding ayahs this month. They renew on the 1st.`;
  return `${left} Need more? Email ${CONTACT_EMAIL}.`;
}
