"use client";

import { useEffect, useState } from "react";
import { loadSpokenClips, type SpokenClips } from "@/lib/spoken/clips";
import type { SpokenVoice } from "@/lib/spoken/voices";
import type { TimelineSegment } from "@/lib/types";

export interface SpokenTranslation {
  clips: SpokenClips | null;
  status: "off" | "loading" | "ready" | "failed";
  /** Ayahs the voice has no recording of. */
  missing: string[];
}

/** The translation of every ayah on the timeline, read by `voice`. */
export function useSpokenClips(
  voice: SpokenVoice | null,
  segments: TimelineSegment[],
): SpokenTranslation {
  const versesKey = [...new Set(segments.map(({ verseKey }) => verseKey))].join(",");
  const key = voice && versesKey ? `${voice.id} ${versesKey}` : null;
  const [result, setResult] = useState<{ key: string; clips: SpokenClips | null } | null>(null);

  useEffect(() => {
    if (!voice || !key) return;
    let alive = true;
    loadSpokenClips(voice, versesKey.split(","))
      .catch((err) => {
        console.warn("The spoken translation did not load", err);
        return null;
      })
      .then((clips) => {
        if (alive) setResult({ key, clips });
      });
    return () => {
      alive = false;
    };
  }, [voice, key, versesKey]);

  if (!key) return { clips: null, status: "off", missing: [] };
  if (result?.key !== key) return { clips: null, status: "loading", missing: [] };
  const { clips } = result;
  if (!clips) return { clips, status: "failed", missing: [] };
  return { clips, status: "ready", missing: versesKey.split(",").filter((verseKey) => !clips.has(verseKey)) };
}
