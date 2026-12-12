// A channel's public page: safe to import from client and server.

import { logoProblem } from "@/lib/branding/branding";
import type { PostPlatform, VideoPassage } from "@/lib/content-plan/types";

export const HANDLE_MIN = 3;
export const HANDLE_MAX = 30;
export const CHANNEL_NAME_MAX = 60;
export const CHANNEL_BIO_MAX = 300;
export const CHANNEL_LINKS_MAX = 5;
export const LINK_LABEL_MAX = 40;
export const LINK_URL_MAX = 300;
export const CHANNEL_VIDEOS_MAX = 100;
const VIDEO_ID_MAX = 36;

const HANDLE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL_PATTERN = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const YOUTUBE_ID_PATTERN = /^[\w-]{11}$/;
const YOUTUBE_PATH_PATTERN = /^\/(?:shorts|embed|live)\/([^/]+)\/?$/;
const YOUTUBE_HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com"];

const RESERVED_HANDLES = new Set(
  (
    "about account admin administrator api approval approvals ayah-tv ayahtv billing channel channels clips community " +
    "contact help library login logo moderator new null official pricing privacy recordings review reviews root " +
    "security settings sign-in staff studio support surah system team terms undefined www"
  ).split(" "),
);

export interface ChannelLink {
  label: string;
  url: string;
}

interface ChannelDetails {
  handle: string;
  name: string;
  bio: string;
  links: ChannelLink[];
}

/** What the owner edits. */
export interface Channel extends ChannelDetails {
  /** A data URL. */
  logo: string | null;
  isPublished: boolean;
  /** Posted videos that show on the page. */
  videoIds: string[];
}

export interface ChannelVideo {
  id: string;
  platform: PostPlatform;
  url: string;
  title: string;
  passage: VideoPassage | null;
  reciter: string | null;
}

/** What anyone can see. */
export interface PublicChannel extends ChannelDetails {
  logoUrl: string | null;
  videos: ChannelVideo[];
}

/** Why a handle can't be used, or null when it can. */
export function handleProblem(handle: string): string | null {
  if (handle.length < HANDLE_MIN || handle.length > HANDLE_MAX) {
    return `Use ${HANDLE_MIN} to ${HANDLE_MAX} characters for the handle.`;
  }
  if (!HANDLE_PATTERN.test(handle)) return "Use a to z, 0 to 9 and single hyphens in the handle.";
  return RESERVED_HANDLES.has(handle) ? "This handle is reserved." : null;
}

function parseHttpsUrl(value: string): URL | null {
  const url = URL.canParse(value) ? new URL(value) : null;
  return url?.protocol === "https:" && !url.username && !url.password ? url : null;
}

/** An https address in its normal form, or null for anything else. */
export function readHttpsUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const href = parseHttpsUrl(value.trim())?.href;
  return href && href.length <= LINK_URL_MAX ? href : null;
}

/** The still YouTube shows for a video, or null when the address is not a YouTube video. */
export function youtubeThumbnail(address: string): string | null {
  const url = parseHttpsUrl(address);
  if (!url) return null;
  const isWatchHost = YOUTUBE_HOSTS.includes(url.hostname);
  const watchId = url.searchParams.get("v") ?? YOUTUBE_PATH_PATTERN.exec(url.pathname)?.[1];
  const id = url.hostname === "youtu.be" ? url.pathname.slice(1) : isWatchHost ? watchId : null;
  return id && YOUTUBE_ID_PATTERN.test(id) ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}

function readLinks(value: unknown): { links: ChannelLink[] } | { problem: string } {
  if (!Array.isArray(value)) return { problem: "Invalid links." };
  if (value.length > CHANNEL_LINKS_MAX) return { problem: `Add up to ${CHANNEL_LINKS_MAX} links.` };
  const links: ChannelLink[] = [];
  for (const entry of value) {
    const { label: rawLabel, url: rawUrl } = (entry ?? {}) as { label?: unknown; url?: unknown };
    const label = typeof rawLabel === "string" ? rawLabel.trim() : "";
    const url = readHttpsUrl(rawUrl);
    if (!label || label.length > LINK_LABEL_MAX) return { problem: "Give each link a short name." };
    if (!url) return { problem: "Links must start with https://" };
    links.push({ label, url });
  }
  return { links };
}

const isVideoId = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= VIDEO_ID_MAX;

/** Read a channel from JSON, or say what is wrong with it. */
export function readChannel(body: unknown): { channel: Channel } | { problem: string } {
  const fields = (body ?? {}) as Record<string, unknown>;
  const { handle, logo, isPublished, videoIds } = fields;
  if (typeof handle !== "string" || typeof fields.name !== "string" || typeof fields.bio !== "string") {
    return { problem: "Invalid channel." };
  }
  if (typeof isPublished !== "boolean" || !Array.isArray(videoIds) || !videoIds.every(isVideoId)) {
    return { problem: "Invalid channel." };
  }
  const name = fields.name.trim();
  const bio = fields.bio.trim();
  const problem = handleProblem(handle) ?? (logo === null ? null : logoProblem(logo));
  if (problem) return { problem };
  if (!name || name.length > CHANNEL_NAME_MAX) return { problem: "Enter a channel name." };
  if (bio.length > CHANNEL_BIO_MAX) return { problem: `Keep the bio under ${CHANNEL_BIO_MAX} characters.` };
  if (videoIds.length > CHANNEL_VIDEOS_MAX) return { problem: `Pick up to ${CHANNEL_VIDEOS_MAX} videos.` };

  const read = readLinks(fields.links);
  if ("problem" in read) return read;
  const publicText = [name, bio, ...read.links.flatMap(({ label, url }) => [label, url])];
  if (publicText.some((text) => EMAIL_PATTERN.test(text))) return { problem: "Leave email addresses off the page." };
  return { channel: { handle, name, bio, links: read.links, logo: logo as string | null, isPublished, videoIds } };
}
