"use client";

import { forgetLocalMedia, localMediaFor, registerLocalMedia } from "@/lib/render/media";

/** The recitations of a batch, downloaded once for all its videos. */
export interface SharedAudio {
  /** The same sources, each at the address of its downloaded copy. */
  load: (audioUrls: Record<string, string>, signal: AbortSignal) => Promise<Record<string, string>>;
  clear: () => void;
}

export function createSharedAudio(): SharedAudio {
  const copies = new Map<string, string>();

  async function copyOf(url: string, signal: AbortSignal): Promise<string> {
    if (localMediaFor(url)) return url;
    const loaded = copies.get(url);
    if (loaded) return loaded;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error("The recitation audio failed to load. Check your connection and try again.");
    const audio = await res.blob();
    const copy = URL.createObjectURL(audio);
    registerLocalMedia(copy, audio);
    copies.set(url, copy);
    return copy;
  }

  return {
    load: async (audioUrls, signal) => {
      const entries = Object.entries(audioUrls).map(async ([id, url]) => [id, await copyOf(url, signal)]);
      return Object.fromEntries(await Promise.all(entries));
    },
    clear: () => {
      for (const copy of copies.values()) {
        forgetLocalMedia(copy);
        URL.revokeObjectURL(copy);
      }
      copies.clear();
    },
  };
}
