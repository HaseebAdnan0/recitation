"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { fetchBilling, waitForBilling } from "@/lib/billing/client";
import { BILLING_CLOSED, type BillingStatus } from "@/lib/billing/types";

/** The user's billing, and a way to run a change while showing it is busy. */
export function useBilling() {
  const { user, loading: sessionLoading, refresh } = useSession();
  const userId = user?.id;
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionLoading) return;
    let current = true;
    fetchBilling()
      .catch(() => BILLING_CLOSED)
      .then((found) => current && setStatus(found));
    return () => {
      current = false;
    };
  }, [sessionLoading, userId]);

  const run = useCallback(async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }, []);

  /** Wait until our server has heard from Paddle, then show the new plan everywhere. */
  const settle = useCallback(
    async (isDone: (status: BillingStatus) => boolean) => {
      if (!(await waitForBilling(isDone))) {
        throw new Error("Paddle is still working on this. Reload the page in a few minutes.");
      }
      setStatus(await fetchBilling());
      await refresh();
    },
    [refresh],
  );

  return { user, status, busy, error, run, settle };
}
