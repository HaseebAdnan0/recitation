"use client";

import { useEffect, useRef, useState } from "react";
import { disconnectInstagram, openInstagramSignIn } from "@/lib/publish/instagram-client";

/** Connect or disconnect Instagram. `usePublishing` picks up the change wherever it is used. */
export function useInstagramConnection() {
  const [error, setError] = useState<string | null>(null);
  const stopListeningRef = useRef<(() => void) | null>(null);

  useEffect(() => () => stopListeningRef.current?.(), []);

  function connect() {
    setError(null);
    stopListeningRef.current?.();
    stopListeningRef.current = openInstagramSignIn((result) => {
      if (result === "failed") setError("Connecting to Instagram failed. Try again.");
    });
  }

  async function disconnect() {
    setError(null);
    const isDone = await disconnectInstagram().catch(() => false);
    if (!isDone) setError("Disconnecting failed. Check your connection and try again.");
  }

  return { error, connect, disconnect };
}
