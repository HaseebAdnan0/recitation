"use client";

import type { FeatureTrack } from "@/lib/clips/features";
import { analyseRecitation, downloadRecitation } from "@/lib/clips/media";
import { localMediaFor } from "@/lib/render/media";
import type { StudioSource } from "@/lib/types";

/** Loudness and pitch of a recording in the Studio, worked out in the browser. */
export async function listenToSource({ url, name }: Pick<StudioSource, "url" | "name">): Promise<FeatureTrack> {
  const audio = localMediaFor(url) ?? (await downloadRecitation(url, `${name}.mp3`));
  return (await analyseRecitation(audio)).track;
}
