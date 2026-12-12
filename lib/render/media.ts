/**
 * Media helpers shared by the live preview and the offscreen exporter.
 *
 * Backgrounds may be local uploads (object URLs, same-origin) or remote Pexels
 * assets (served through our CORS-friendly media proxy so the canvas stays
 * untainted and `captureStream()` works).
 */

import type { BackgroundAsset } from "@/lib/types";
import { isAllowedProxyHost, proxied } from "@/lib/proxy-hosts";

/**
 * Resolve a background asset to a canvas-drawable URL.
 *
 * - `upload` assets are already object URLs (same-origin) → use as-is.
 * - Remote assets on an allowlisted host → route through `/api/proxy` so the
 *   response carries permissive CORS headers (keeps the canvas untainted).
 * - Anything else falls back to the raw URL (best effort; may taint).
 */
export function resolveBackgroundUrl(bg: BackgroundAsset): string {
  if (bg.source === "upload") return bg.url;
  if (isAllowedProxyHost(bg.url)) return proxied(bg.url);
  return bg.url;
}

/** Local files behind object URLs, so large videos are read in place, never copied. */
const localMedia = new Map<string, Blob>();

/** Remember the file behind an object URL this app minted. */
export function registerLocalMedia(url: string, file: Blob): void {
  localMedia.set(url, file);
}

/** Let go of a file that is no longer needed. */
export function forgetLocalMedia(url: string): void {
  localMedia.delete(url);
}

/** The file behind an object URL, if this app minted it. */
export function localMediaFor(url: string): Blob | undefined {
  return localMedia.get(url);
}

/** Where a synced background video should be at recitation-audio time `audioSec`. */
export function syncedVideoTime(background: BackgroundAsset, audioSec: number): number | null {
  return background.syncOffsetSec === undefined ? null : background.syncOffsetSec + audioSec;
}

/**
 * Load an image background. `crossOrigin = "anonymous"` is required so the
 * decoded pixels can be drawn to a canvas that is later captured/exported.
 */
export function loadBackgroundImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The background image failed to load. Pick another background and try again."));
    img.src = url;
  });
}

/**
 * Create a muted, looping video element for a video background. Resolves once
 * the element has enough data to render its first frame (`canplay`). The
 * caller is responsible for calling `.play()` when it wants frames to advance.
 */
export function createBackgroundVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "auto";
    // Helps some browsers expose frames to canvas before play().
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");

    const onReady = () => {
      cleanup();
      resolve(video);
    };
    const onError = () => {
      cleanup();
      reject(new Error("The background video failed to load. Pick another background and try again."));
    };
    const cleanup = () => {
      video.removeEventListener("canplay", onReady);
      video.removeEventListener("error", onError);
    };

    video.addEventListener("canplay", onReady, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.src = url;
    // Do NOT autoplay — the caller decides when playback starts.
    video.load();
  });
}

/**
 * Create an audio element for a recitation track. `crossOrigin = "anonymous"`
 * lets us route it through a WebAudio graph during export — but only for
 * cross-origin (proxied reciter) URLs. Same-origin `blob:` uploads need no CORS
 * mode, and setting it can make `play()` reject in some Chrome configs.
 */
export function createAudioElement(url: string): HTMLAudioElement {
  const audio = new Audio();
  if (!url.startsWith("blob:")) audio.crossOrigin = "anonymous";
  audio.preload = "auto";
  audio.src = url;
  return audio;
}
