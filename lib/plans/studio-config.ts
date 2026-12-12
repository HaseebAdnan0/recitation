import { planAllows, type PlanId } from "@/lib/plans/plans";
import type { ExportResolution, StudioConfig } from "@/lib/types";

/** The largest resolution every plan and browser has. */
export const STANDARD_MAX_RESOLUTION: ExportResolution = "1440p";

/**
 * A project's settings as a plan may use them, for the preview and the export. A project made on
 * another plan falls back to AyahTV's branding, 1440p and no spoken translation, and keeps its own choices saved.
 */
export function configForPlan(config: StudioConfig, plan: PlanId): StudioConfig {
  const losesBranding = Boolean(config.branding) && !planAllows(plan, "ownBranding");
  const loses4k = config.resolution === "2160p" && !planAllows(plan, "exports4k");
  const losesVoice = Boolean(config.spokenVoiceId) && !planAllows(plan, "spokenTranslation");
  if (!losesBranding && !loses4k && !losesVoice) return config;
  return {
    ...config,
    branding: losesBranding ? null : config.branding,
    spokenVoiceId: losesVoice ? null : config.spokenVoiceId,
    resolution: loses4k ? STANDARD_MAX_RESOLUTION : config.resolution,
  };
}
