"use client";

import { useState, useSyncExternalStore } from "react";
import { forgetGoogleAccount, isSignedInToGoogle, onGoogleAccountChange, signInToGoogle } from "@/lib/publish/youtube";

const signedOutOnServer = () => false;

/** Sign in to YouTube ahead of an upload. Lasts until the page is reloaded or closed. */
export function useYouTubeConnection(clientId: string) {
  const isConnected = useSyncExternalStore(onGoogleAccountChange, isSignedInToGoogle, signedOutOnServer);
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    setError(null);
    try {
      await signInToGoogle(clientId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connecting to YouTube failed. Try again.");
    }
  }

  return { isConnected, error, connect, disconnect: forgetGoogleAccount };
}
