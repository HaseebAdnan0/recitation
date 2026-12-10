export const YOUTUBE_TITLE_MAX = 100;
export const YOUTUBE_DESCRIPTION_MAX = 5000;
export const INSTAGRAM_CAPTION_MAX = 2200;

const MEGABYTE = 1024 * 1024;
export const INSTAGRAM_MAX_BYTES = 300 * MEGABYTE;
const INSTAGRAM_MIN_SECONDS = 3;
const INSTAGRAM_MAX_SECONDS = 15 * 60;
const INSTAGRAM_MAX_WIDTH = 1920;

export interface VideoFacts {
  bytes: number;
  seconds: number;
  width: number;
}

/** Why Instagram would reject this video as a reel, or null when it fits. */
export function instagramProblem({ bytes, seconds, width }: VideoFacts): string | null {
  if (seconds < INSTAGRAM_MIN_SECONDS) return "Instagram reels need at least 3 seconds. Make a longer video.";
  if (seconds > INSTAGRAM_MAX_SECONDS) return "Instagram reels stop at 15 minutes. Make a shorter video.";
  if (width > INSTAGRAM_MAX_WIDTH) return "This video is too wide for Instagram. Export again at 1080p.";
  if (bytes > INSTAGRAM_MAX_BYTES) return "This video is larger than 300 MB. Export again at a lower resolution.";
  return null;
}

/** YouTube rejects titles and descriptions holding angle brackets. */
export function youtubeText(text: string, max: number): string {
  return Array.from(text.replace(/[<>]/g, "").trim()).slice(0, max).join("");
}
