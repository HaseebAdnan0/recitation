import type { AspectRatio } from "./types";

/** Minimal className combiner (truthy strings only). */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/** Pixel dimensions for each supported aspect ratio (render resolution). */
export const ASPECT_DIMENSIONS: Record<AspectRatio, { width: number; height: number }> = {
  "16:9": { width: 1920, height: 1080 },
  "9:16": { width: 1080, height: 1920 },
  "1:1": { width: 1080, height: 1080 },
  "4:5": { width: 1080, height: 1350 },
};

/** CSS aspect-ratio value for previews. */
export const ASPECT_CSS: Record<AspectRatio, string> = {
  "16:9": "16 / 9",
  "9:16": "9 / 16",
  "1:1": "1 / 1",
  "4:5": "4 / 5",
};

/** Format milliseconds as "m:ss" or "h:mm:ss". */
export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Human "~2min 11s" style estimate. */
export function formatEstimate(ms: number): string {
  const totalSec = Math.round(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m === 0) return `${s}s`;
  return `${m}min${s ? ` ${s}s` : ""}`;
}

/**
 * Strip Quran.com translation footnote markup, e.g.
 *   `Praise be to Allah<sup foot_note=123>1</sup>` -> `Praise be to Allah`.
 * Also removes stray HTML tags and collapses whitespace.
 */
export function cleanTranslation(text: string): string {
  return text
    .replace(/<sup[^>]*>.*?<\/sup>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// ─── Arabic normalisation (for ASR ↔ known-text alignment) ──────────────────

const ARABIC_DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۜ۟-۪ۨ-ۭ࣓-ࣿ]/g;
const TATWEEL = /ـ/g;
const QURANIC_ANNOTATION = /[ۖ-ࣰۭ-ࣿ]/g; // small high signs etc.

/**
 * Normalise an Arabic word for fuzzy comparison: remove harakat/tatweel,
 * unify alif/hamza/ya/ta-marbuta forms, drop non-letters.
 * Used to align noisy ASR output against canonical ayah words.
 */
export function normalizeArabic(input: string): string {
  return input
    .replace(ARABIC_DIACRITICS, "")
    .replace(QURANIC_ANNOTATION, "")
    .replace(TATWEEL, "")
    // alif variants -> bare alif
    .replace(/[آأإٱ]/g, "ا")
    // alif maqsura -> ya
    .replace(/ى/g, "ي")
    // ta marbuta -> ha
    .replace(/ة/g, "ه")
    // hamza on waw/ya -> waw/ya
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    // standalone hamza -> drop
    .replace(/ء/g, "")
    // remove anything that's not Arabic letters
    .replace(/[^ء-ي]/g, "")
    .trim();
}

/** Split an ayah's Arabic text into normalised word tokens (drops empties). */
export function tokenizeArabic(text: string): string[] {
  return text
    .split(/\s+/)
    .map(normalizeArabic)
    .filter((w) => w.length > 0);
}

/** Clamp a number to a range. */
export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** Build a contiguous range [from..to] inclusive. */
export function range(from: number, to: number): number[] {
  const out: number[] = [];
  for (let i = from; i <= to; i++) out.push(i);
  return out;
}
