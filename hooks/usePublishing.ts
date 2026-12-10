"use client";

import { useCallback, useEffect, useState } from "react";

export interface PublishingOptions {
  youtubeClientId: string | null;
  instagram: { username: string | null } | null;
}

const NONE: PublishingOptions = { youtubeClientId: null, instagram: null };

async function fetchOptions(): Promise<PublishingOptions> {
  try {
    const res = await fetch("/api/publish/config", { cache: "no-store" });
    return res.ok ? ((await res.json()) as PublishingOptions) : NONE;
  } catch {
    return NONE;
  }
}

/** The publishing services this server offers. */
export function usePublishing(): PublishingOptions & { refresh: () => Promise<void> } {
  const [options, setOptions] = useState(NONE);

  useEffect(() => {
    let current = true;
    void fetchOptions().then((next) => {
      if (current) setOptions(next);
    });
    return () => {
      current = false;
    };
  }, []);

  const refresh = useCallback(async () => setOptions(await fetchOptions()), []);
  return { ...options, refresh };
}
