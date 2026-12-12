import type { AspectRatio, ExportResolution } from "./types";

/** Minimal className combiner (truthy strings only). */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/**
 * Pixel dimensions for each supported aspect ratio at the 1080-class reference
 * (used for the preview canvas and as the base that {@link resolveExportDimensions}
 * scales for the chosen output resolution).
 */
export const ASPECT_DIMENSIONS: Record<AspectRatio, { width: number; height: number }> = {
  "16:9": { width: 1920, height: 1080 },
  "9:16": { width: 1080, height: 1920 },
  "1:1": { width: 1080, height: 1080 },
  "4:5": { width: 1080, height: 1350 },
};

/** Short-edge (vertical-class) pixel height for each resolution tier. */
export const RESOLUTION_HEIGHTS: Record<ExportResolution, number> = {
  "720p": 720,
  "1080p": 1080,
  "1440p": 1440,
  "2160p": 2160,
};

/** Selectable output resolution tiers (smallest → largest), for the UI. */
export const RESOLUTION_OPTIONS: ExportResolution[] = ["720p", "1080p", "1440p", "2160p"];

/**
 * Resolve the actual export pixel dimensions for an aspect ratio + resolution
 * tier. The aspect's 1080-class base is scaled by the tier and rounded to even
 * numbers (H.264 requires even width/height).
 */
export function resolveExportDimensions(
  aspect: AspectRatio,
  resolution: ExportResolution,
): { width: number; height: number } {
  const base = ASPECT_DIMENSIONS[aspect];
  const scale = RESOLUTION_HEIGHTS[resolution] / 1080;
  const even = (n: number) => {
    const r = Math.round(n * scale);
    return r % 2 === 0 ? r : r + 1;
  };
  return { width: even(base.width), height: even(base.height) };
}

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

/** Format milliseconds with hundredths, as "m:ss.cc" or "h:mm:ss.cc". */
export function formatTimestamp(ms: number): string {
  const hundredths = Math.max(0, Math.round(ms / 10));
  const wholeSec = Math.floor(hundredths / 100);
  return `${formatDuration(wholeSec * 1000)}.${String(hundredths % 100).padStart(2, "0")}`;
}

/** Read "ss.cc", "m:ss.cc" or "h:mm:ss.cc" as milliseconds; null if malformed. */
export function parseTimestamp(text: string): number | null {
  const match = /^(?:(?:(\d+):)?(\d{1,3}):)?(\d+(?:\.\d+)?)$/.exec(text.trim());
  if (!match) return null;
  const [, hours = "0", minutes, seconds] = match;
  if (minutes !== undefined && Number(seconds) >= 60) return null;
  return Math.round((Number(hours) * 3600 + Number(minutes ?? 0) * 60 + Number(seconds)) * 1000);
}

/** Human "~2min 11s" style estimate. */
export function formatEstimate(ms: number): string {
  const totalSec = Math.round(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m === 0) return `${s}s`;
  return `${m}min${s ? ` ${s}s` : ""}`;
}

const INNERMOST_FOOTNOTE = /<sup[^<>]*>[^<]*<\/sup>/gi;

/** Some footnote marks sit inside another one's tag, so they go from the inside out. */
function withoutFootnotes(text: string): string {
  const stripped = text.replace(INNERMOST_FOOTNOTE, "");
  return stripped === text ? text : withoutFootnotes(stripped);
}

/**
 * Strip Quran.com translation footnote markup, e.g.
 *   `Praise be to Allah<sup foot_note=123>1</sup>` -> `Praise be to Allah`.
 * Also removes stray HTML tags and collapses whitespace.
 */
export function cleanTranslation(text: string): string {
  return withoutFootnotes(text)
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
    // Uthmani spells long ā with a dagger alif (ٱلْعَٰلَمِينَ) where ASR writes a
    // full alif (العالمين), and the reverse (ٱلرَّحْمَٰنِ vs الرحمن), so medial
    // alifs are dropped on both sides to compare the consonant skeleton.
    .replace(/(?<=.)ا/g, "")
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
