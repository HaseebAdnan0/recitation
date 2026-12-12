// The logo and end screen text on a video: safe to import from client and server.

import { BRAND_SITE } from "@/lib/brand";

export const BRAND_LOGOS = ["ayahtv", "own", "none"] as const;
export type BrandLogo = (typeof BRAND_LOGOS)[number];

export const BRAND_CORNERS = ["top-right", "top-left", "bottom-right", "bottom-left"] as const;
export type BrandCorner = (typeof BRAND_CORNERS)[number];

export interface Branding {
  logo: BrandLogo;
  /** The user's own logo as a data URL, kept while another choice shows. */
  image: string | null;
  corner: BrandCorner;
  /** The end screen's smaller line. */
  endLine: string;
  /** The end screen's site or handle. */
  endSite: string;
}

export const AYAHTV_BRANDING: Branding = { logo: "ayahtv", image: null, corner: "top-right", endLine: "", endSite: "" };
export const AYAHTV_END_LINE = "Make Quran videos like this";

export const END_LINE_MAX = 60;
export const END_SITE_MAX = 40;
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
/** A logo once the browser has made it smaller. */
export const LOGO_MAX_BYTES = 200 * 1024;

const LOGO_URL_PATTERN = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/;
/** Base64 characters that hold the bytes naming an image's type. */
const SIGNATURE_CHARS = 16;
const SIGNATURES: Record<string, RegExp> = {
  "image/png": /^\x89PNG\r\n\x1a\n/,
  "image/jpeg": /^\xff\xd8\xff/,
  "image/webp": /^RIFF[^]{4}WEBP/,
};

/** Why an image can't be a logo, or null when it can. */
export function logoProblem(image: unknown): string | null {
  const notAnImage = "Use a PNG, JPG or WebP logo.";
  // Checked before the pattern, so a huge string is never searched.
  if (typeof image !== "string") return notAnImage;
  if (image.length > LOGO_MAX_BYTES * 2) return "This logo is too big.";
  const [, type, base64] = LOGO_URL_PATTERN.exec(image) ?? [];
  if (!type || base64.length % 4 !== 0) return notAnImage;
  if (!SIGNATURES[type].test(atob(base64.slice(0, SIGNATURE_CHARS)))) return notAnImage;
  const padding = base64.length - base64.replace(/=+$/, "").length;
  return (base64.length / 4) * 3 - padding > LOGO_MAX_BYTES ? "This logo is too big." : null;
}

const isOneOf = <T extends string>(options: readonly T[], value: unknown): value is T =>
  (options as readonly unknown[]).includes(value);

/** Read branding from JSON, or say what is wrong with it. */
export function readBranding(value: unknown): { branding: Branding } | { problem: string } {
  const { logo, image, corner, endLine, endSite } = (value ?? {}) as Record<string, unknown>;
  if (!isOneOf(BRAND_LOGOS, logo) || !isOneOf(BRAND_CORNERS, corner)) return { problem: "Invalid branding." };
  if (typeof endLine !== "string" || typeof endSite !== "string") return { problem: "Invalid branding." };
  if (endLine.length > END_LINE_MAX) return { problem: `Keep the end screen line under ${END_LINE_MAX} characters.` };
  if (endSite.length > END_SITE_MAX) return { problem: `Keep the site or handle under ${END_SITE_MAX} characters.` };
  const problem = image === null && logo !== "own" ? null : logoProblem(image);
  if (problem) return { problem };
  return { branding: { logo, image: image as string | null, corner, endLine: endLine.trim(), endSite: endSite.trim() } };
}

/** The words of the end screen. AyahTV's stand in for blank ones only beside its logo. */
export function endScreenText({ logo, endLine, endSite }: Branding): { line: string; site: string } {
  const isAyahTv = logo === "ayahtv";
  return {
    line: endLine.trim() || (isAyahTv ? AYAHTV_END_LINE : ""),
    site: endSite.trim() || (isAyahTv ? BRAND_SITE : ""),
  };
}
