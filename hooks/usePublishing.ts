"use client";

import { useEffect, useState } from "react";
import type { PlatformAccounts } from "@/lib/publish/accounts";
import { accountChannel } from "@/lib/publish/channel";

export interface PublishingOptions {
  youtubeClientId: string | null;
  /** Null when this server does not save channels, so Google asks at each visit. */
  youtube: PlatformAccounts | null;
  instagram: PlatformAccounts | null;
}

const NONE: PublishingOptions = { youtubeClientId: null, youtube: null, instagram: null };

async function fetchOptions(): Promise<PublishingOptions> {
  try {
    const res = await fetch("/api/publish/config", { cache: "no-store" });
    return res.ok ? ((await res.json()) as PublishingOptions) : NONE;
  } catch {
    return NONE;
  }
}

/** The publishing services this server offers, kept current as accounts are connected or disconnected. */
export function usePublishing(): PublishingOptions {
  const [options, setOptions] = useState(NONE);

  useEffect(() => {
    let current = true;
    const load = () =>
      void fetchOptions().then((next) => {
        if (current) setOptions(next);
      });
    load();
    const channels = (["youtube", "instagram"] as const).map(
      (platform) => new BroadcastChannel(accountChannel(platform)),
    );
    for (const channel of channels) channel.onmessage = load;
    return () => {
      current = false;
      for (const channel of channels) channel.close();
    };
  }, []);

  return options;
}
