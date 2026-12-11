import type { StudioConfig } from "@/lib/types";

export type PlatformId = "instagram-reel" | "youtube-short" | "tiktok" | "youtube-video" | "instagram-post";

export interface Platform {
  id: PlatformId;
  label: string;
  icon: "instagram" | "youtube" | "tiktok";
  aspectRatio: StudioConfig["aspectRatio"];
}

export const PLATFORMS: Platform[] = [
  { id: "instagram-reel", label: "Instagram Reel", icon: "instagram", aspectRatio: "9:16" },
  { id: "youtube-short", label: "YouTube Short", icon: "youtube", aspectRatio: "9:16" },
  { id: "tiktok", label: "TikTok", icon: "tiktok", aspectRatio: "9:16" },
  { id: "youtube-video", label: "YouTube video", icon: "youtube", aspectRatio: "16:9" },
  { id: "instagram-post", label: "Instagram post", icon: "instagram", aspectRatio: "4:5" },
];

const YOUTUBE_SHORT_MAX_MS = 3 * 60 * 1000;

/** Something to know before posting a video of this length, or null. */
export function platformNote(id: PlatformId | undefined, durationMs: number): string | null {
  if (id !== "youtube-short" || durationMs <= YOUTUBE_SHORT_MAX_MS) return null;
  return "YouTube Shorts stop at 3 minutes. YouTube will post this as a regular video unless you remove some ayahs.";
}
