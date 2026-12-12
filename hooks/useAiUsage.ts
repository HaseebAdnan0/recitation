"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import type { AiUsage } from "@/lib/usage/limits";

/** This month's ayah detection, or null while it loads. `refresh` asks again after some is used. */
export function useAiUsage(): { usage: AiUsage | null; refresh: () => void } {
  const userId = useSession().user?.id;
  const [usage, setUsage] = useState<AiUsage | null>(null);
  const [requests, setRequests] = useState(0);

  useEffect(() => {
    if (userId === undefined) return;
    let current = true;
    fetch("/api/usage", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<AiUsage>) : null))
      .then((found) => current && setUsage(found))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [userId, requests]);

  const refresh = useCallback(() => setRequests((count) => count + 1), []);
  return { usage, refresh };
}
