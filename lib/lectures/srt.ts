// Captions as SubRip (.srt) files. Pure + unit-testable.

import { quoteText, type AyahLibrary } from "@/lib/lectures/ayah-text";
import type { LectureCaption } from "@/lib/lectures/captions";
import { isAllEnglish, languageOf, type LectureLanguage } from "@/lib/lectures/languages";

/** The talk as spoken, or in English. */
export type CaptionTrack = "spoken" | "english";

export const MACHINE_TRANSLATION = "Machine translation";

function srtTime(ms: number): string {
  const total = Math.max(0, Math.round(ms));
  const pad = (value: number, length = 2) => String(value).padStart(length, "0");
  const hours = Math.floor(total / 3_600_000);
  const minutes = Math.floor(total / 60_000) % 60;
  const seconds = Math.floor(total / 1000) % 60;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)},${pad(total % 1000, 3)}`;
}

/** A blank line or an arrow inside a caption would end it early. */
const safeText = (text: string) =>
  text
    .replace(/-->/g, "→")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");

export function toSrt(cues: Array<{ startMs: number; endMs: number; text: string }>): string {
  return cues
    .map((cue) => ({ ...cue, text: safeText(cue.text) }))
    .filter(({ text, startMs, endMs }) => text && endMs > startMs)
    .map(({ startMs, endMs, text }, i) => `${i + 1}\n${srtTime(startMs)} --> ${srtTime(endMs)}\n${text}\n`)
    .join("\n");
}

/** Whether a caption's words on this track were translated by a machine. */
export function isMachineTranslated({ quote, text, english }: LectureCaption, track: CaptionTrack): boolean {
  return track === "english" && !quote && Boolean(english?.trim()) && !isAllEnglish(text);
}

/** Ordinary speech as a track shows it. */
export function speechOn(caption: LectureCaption, track: CaptionTrack): string {
  return (track === "english" && caption.english?.trim()) || caption.text;
}

/** The whole track as a file. Throws when an ayah's text is missing, rather than fall back to the transcript. */
export function captionsToSrt(captions: LectureCaption[], track: CaptionTrack, library: AyahLibrary): string {
  const firstTranslated = captions.find((caption) => isMachineTranslated(caption, track));
  return toSrt(
    captions.map((caption) => {
      const { startMs, endMs, quote } = caption;
      if (!quote) {
        const label = caption === firstTranslated ? `[${MACHINE_TRANSLATION}]\n` : "";
        return { startMs, endMs, text: label + speechOn(caption, track) };
      }
      const ayah = quoteText(quote, library);
      if (!ayah) throw new Error("The ayahs did not load. Try again.");
      return { startMs, endMs, text: `${ayah.arabic}\n${ayah.translation}\n(${ayah.reference})` };
    }),
  );
}

/** The language most of the talk is in, ayahs aside. */
export function mainLanguage(captions: LectureCaption[]): LectureLanguage {
  const spoken = captions.filter(({ quote }) => !quote).map(({ text }) => languageOf(text));
  const count = (language: LectureLanguage) => spoken.filter((other) => other === language).length;
  return (["ar", "en", "ur"] as const).reduce((best, language) => (count(language) > count(best) ? language : best));
}
