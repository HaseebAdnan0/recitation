// Links to posts: safe to import from client and server.

import type { PostPlatform } from "@/lib/content-plan/types";

export const PLATFORM_NAMES: Record<PostPlatform, string> = {
  youtube: "YouTube",
  instagram: "Instagram",
  tiktok: "TikTok",
  facebook: "Facebook",
};

const PLATFORM_HOSTS: Record<PostPlatform, string[]> = {
  youtube: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"],
  instagram: ["instagram.com", "www.instagram.com"],
  tiktok: ["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"],
  facebook: ["facebook.com", "www.facebook.com", "m.facebook.com", "web.facebook.com", "fb.watch"],
};

const LINK_MAX = 500;

/** The link when it is an https address on the platform's own site, or null. */
export function readPostLink(platform: PostPlatform, value: unknown): string | null {
  if (typeof value !== "string" || !URL.canParse(value.trim())) return null;
  const url = new URL(value.trim());
  const isPlatformPage =
    url.protocol === "https:" &&
    !url.port &&
    !url.username &&
    !url.password &&
    url.pathname !== "/" &&
    PLATFORM_HOSTS[platform].includes(url.hostname);
  return isPlatformPage && url.href.length <= LINK_MAX ? url.href : null;
}
