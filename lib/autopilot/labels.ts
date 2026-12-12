import type { PostPlatform } from "@/lib/content-plan/types";

/** Sunday first, as `Date.getDay` counts. */
export const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const PLATFORM_NAMES: Record<PostPlatform, string> = {
  youtube: "YouTube",
  instagram: "Instagram",
  tiktok: "TikTok",
  facebook: "Facebook",
};
