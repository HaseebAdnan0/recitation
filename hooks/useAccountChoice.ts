"use client";

import { useState } from "react";
import type { PlatformAccounts, SocialAccount } from "@/lib/publish/accounts";

/** The account to post to: the one picked, or the oldest one ready. */
export function useAccountChoice(connected: PlatformAccounts | null) {
  const [accountId, setAccountId] = useState<string | null>(null);
  const ready = connected?.accounts.filter(({ status }) => status === "ready") ?? [];
  const account: SocialAccount | undefined = ready.find(({ id }) => id === accountId) ?? ready[0];
  return { account: account ?? null, ready, choose: setAccountId };
}
