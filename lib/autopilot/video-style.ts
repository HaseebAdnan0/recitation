"use client";

import type { Autopilot } from "@/lib/autopilot/types";
import { readBranding, type Branding } from "@/lib/branding/branding";
import { loadBrandKit } from "@/lib/branding/client";
import type { PlanId } from "@/lib/plans/plans";
import { configForPlan } from "@/lib/plans/studio-config";
import { readFile } from "@/lib/projects/browser-storage";
import { migrateProject } from "@/lib/projects/migrate";
import { filesNeeded, unpackProject } from "@/lib/projects/pack";
import type { StudioProject } from "@/lib/projects/types";
import { registerLocalMedia } from "@/lib/render/media";
import { requestJson } from "@/lib/request-json";
import { DEFAULT_CONFIG } from "@/lib/store";
import type { BackgroundClip, StudioConfig } from "@/lib/types";

/** A background cut from a recitation's own video is in step with that recitation, so here it only loops. */
function unsynced(clip: BackgroundClip): BackgroundClip {
  return { ...clip, background: { ...clip.background, syncOffsetSec: undefined } };
}

function savedBranding({ branding }: StudioConfig): Branding | null {
  const read = readBranding(branding);
  return "branding" in read ? read.branding : null;
}

/** A project's look. `loadProject` would also ask for its audio, and change what an open Studio saves over. */
async function projectConfig(projectId: string): Promise<StudioConfig> {
  const { project: saved } = await requestJson<{ project: StudioProject }>(`/api/projects/${projectId}`);
  const look: StudioProject = { ...migrateProject(saved), sources: {}, segments: [] };
  const urls = new Map<string, string>();
  for (const [key, name] of filesNeeded(look)) {
    const file = await readFile(key);
    if (!file) throw new Error(`The style uses ${name}, which is not in this browser. Open the project in the Studio to add it.`);
    const url = URL.createObjectURL(file);
    registerLocalMedia(url, file);
    urls.set(key, url);
  }
  const { config } = unpackProject(look, urls);
  return {
    ...DEFAULT_CONFIG,
    ...config,
    backgrounds: config.backgrounds.map(unsynced),
    branding: savedBranding(config),
  };
}

/** The settings an autopilot's videos are made with. */
export async function loadVideoStyle({ projectId }: Autopilot, plan: PlanId): Promise<StudioConfig> {
  const config = projectId ? await projectConfig(projectId) : { ...DEFAULT_CONFIG, branding: await loadBrandKit() };
  return configForPlan(config, plan);
}
