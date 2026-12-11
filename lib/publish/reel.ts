// What someone chooses when posting a reel. Safe on the client and the server.

import { INSTAGRAM_CAPTION_MAX } from "@/lib/publish/limits";

export const HASHTAGS_MAX = 30;
export const MENTIONS_MAX = 20;
export const COLLABORATORS_MAX = 3;
const AUDIO_NAME_MAX = 100;
const USERNAME = /^[a-z0-9._]{1,30}$/i;

export interface ReelOptions {
  caption: string;
  /** The moment shown as the cover. */
  coverMs: number;
  /** Usernames invited to share the reel on their own profile. */
  collaborators: string[];
  /** What Instagram calls the sound. Empty keeps its own name. */
  audioName: string;
  shareToFeed: boolean;
  /** Shown only to people who don't follow the account, until it's shared from the app. */
  isTrial: boolean;
  isAiGenerated: boolean;
}

/** The parts of a post, before they become one caption. */
export interface PostText {
  title: string;
  caption: string;
  hashtags: string;
}

/** Split names typed with spaces or commas, without the "@". */
export function readUsernames(text: string): string[] {
  return [...new Set(text.split(/[\s,]+/).map((name) => name.replace(/^@/, "")).filter(Boolean))];
}

/** Hashtags typed or written any way, as "#one #two". */
export function readHashtags(text: string): string[] {
  const tags = text.split(/[\s,#]+/).map((tag) => tag.replace(/[^\p{L}\p{M}\p{N}_]/gu, "")).filter(Boolean);
  return [...new Map(tags.map((tag) => [tag.toLowerCase(), `#${tag}`])).values()];
}

/** The caption Instagram gets. Reels have no title, so it's the first line. */
export function joinCaption({ title, caption, hashtags }: PostText): string {
  return [title.trim(), caption.trim(), readHashtags(hashtags).join(" ")].filter(Boolean).join("\n\n");
}

/** Why Instagram would reject these choices, or null. */
export function reelProblem({ caption, collaborators }: Pick<ReelOptions, "caption" | "collaborators">): string | null {
  if (caption.length > INSTAGRAM_CAPTION_MAX) return `Shorten the text by ${caption.length - INSTAGRAM_CAPTION_MAX} characters.`;
  if ((caption.match(/#[\p{L}\p{N}_]/gu) ?? []).length > HASHTAGS_MAX) return `Instagram allows ${HASHTAGS_MAX} hashtags. Remove some.`;
  if ((caption.match(/(?<!\w)@\w/g) ?? []).length > MENTIONS_MAX) return `Instagram allows ${MENTIONS_MAX} mentions. Remove some.`;
  if (collaborators.length > COLLABORATORS_MAX) return `Instagram allows ${COLLABORATORS_MAX} collaborators. Remove some.`;
  const invalid = collaborators.find((name) => !USERNAME.test(name));
  return invalid ? `"${invalid}" is not an Instagram username.` : null;
}

/** Choices sent by a browser, with anything malformed replaced. */
export function readReelOptions(body: Partial<Record<keyof ReelOptions, unknown>> | null): ReelOptions {
  const coverMs = Number(body?.coverMs);
  return {
    caption: String(body?.caption ?? ""),
    coverMs: Number.isFinite(coverMs) ? Math.max(0, Math.round(coverMs)) : 0,
    collaborators: Array.isArray(body?.collaborators) ? body.collaborators.map(String) : [],
    audioName: String(body?.audioName ?? "").trim().slice(0, AUDIO_NAME_MAX),
    shareToFeed: body?.shareToFeed !== false,
    isTrial: body?.isTrial === true,
    isAiGenerated: body?.isAiGenerated === true,
  };
}

/** The choices as Instagram's API names them. */
export function reelFields(options: ReelOptions): Record<string, string> {
  return {
    caption: options.caption,
    share_to_feed: String(options.shareToFeed),
    thumb_offset: String(options.coverMs),
    ...(options.collaborators.length > 0 && { collaborators: JSON.stringify(options.collaborators) }),
    ...(options.audioName && { audio_name: options.audioName }),
    ...(options.isTrial && { trial_params: JSON.stringify({ graduation_strategy: "MANUAL" }) }),
    ...(options.isAiGenerated && { is_ai_generated: "true" }),
  };
}
