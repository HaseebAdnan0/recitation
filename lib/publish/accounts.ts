// Social accounts videos can be posted to: safe to import from client and server.

export type Platform = "youtube" | "instagram";

export const PLATFORM_NAMES: Record<Platform, string> = { youtube: "YouTube", instagram: "Instagram" };

/** An expired account needs connecting again. One over the limit waits for a bigger plan. */
export type AccountStatus = "ready" | "expired" | "over-limit";

export interface SocialAccount {
  id: string;
  name: string;
  picture: string | null;
  status: AccountStatus;
}

export interface PlatformAccounts {
  /** Oldest first. */
  accounts: SocialAccount[];
  /** How many the plan allows. */
  limit: number;
}

/** What each account can do now. `expiries` is oldest first, since a smaller plan keeps the oldest accounts. */
export function accountStatuses(expiries: readonly (Date | null)[], limit: number, now = Date.now()): AccountStatus[] {
  return expiries.map((expiresAt, index) => {
    if (index >= limit) return "over-limit";
    return expiresAt && expiresAt.getTime() <= now ? "expired" : "ready";
  });
}

export function limitMessage(platform: Platform, limit: number): string {
  const accounts = limit === 1 ? "account" : "accounts";
  return `Your plan allows ${limit} ${PLATFORM_NAMES[platform]} ${accounts}. Disconnect one or upgrade.`;
}
