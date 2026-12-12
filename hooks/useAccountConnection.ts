"use client";

import { useEffect, useRef, useState } from "react";
import { limitMessage, PLATFORM_NAMES, type Platform } from "@/lib/publish/accounts";
import { disconnectAccount, openSignIn } from "@/lib/publish/accounts-client";

/** Connect or disconnect accounts on a platform. `usePublishing` picks up the change wherever it is used. */
export function useAccountConnection(platform: Platform, limit: number) {
  const [error, setError] = useState<string | null>(null);
  const stopListeningRef = useRef<(() => void) | null>(null);

  useEffect(() => () => stopListeningRef.current?.(), []);

  function connect() {
    setError(null);
    stopListeningRef.current?.();
    stopListeningRef.current = openSignIn(platform, (result) => {
      if (result === "failed") setError(`Connecting to ${PLATFORM_NAMES[platform]} failed. Try again.`);
      if (result === "limit") setError(limitMessage(platform, limit));
    });
  }

  async function disconnect(accountId: string) {
    setError(null);
    try {
      setError(await disconnectAccount(platform, accountId));
    } catch {
      setError("Disconnecting failed. Check your connection and try again.");
    }
  }

  return { error, connect, disconnect };
}
