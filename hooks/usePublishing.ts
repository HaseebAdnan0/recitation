"use client";

import { useEffect, useState } from "react";
import { INSTAGRAM_CHANNEL } from "@/lib/publish/channel";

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

/** The publishing services this server offers, kept current as Instagram is connected or disconnected. */
export function usePublishing(): PublishingOptions {
  const [options, setOptions] = useState(NONE);

  useEffect(() => {
    let current = true;
    const load = () =>
      void fetchOptions().then((next) => {
        if (current) setOptions(next);
      });
    load();
    const channel = new BroadcastChannel(INSTAGRAM_CHANNEL);
    channel.onmessage = load;
    return () => {
      current = false;
      channel.close();
    };
  }, []);

  return options;
}
