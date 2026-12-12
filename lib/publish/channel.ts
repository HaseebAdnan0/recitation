import type { Platform } from "@/lib/publish/accounts";

/** Tells open pages what happened in a platform's sign-in popup, and when an account is disconnected. */
export function accountChannel(platform: Platform): string {
  return `ayahtv-${platform}`;
}

/** "limit" means the plan has no room for another account. */
export type ConnectResult = "connected" | "cancelled" | "failed" | "limit";

export type AccountMessage = ConnectResult | "disconnected";
