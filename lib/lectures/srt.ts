// Captions as SubRip (.srt) files. Pure + unit-testable.

import { quoteText, type AyahLibrary } from "@/lib/lectures/ayah-text";
import { needsTranslation, type LectureCaption } from "@/lib/lectures/captions";

/** The talk in Arabic only, or with each caption's translation under it. */
export type CaptionTrack = "arabic" | "translated";

export const MACHINE_TRANSLATION = "Machine translation";
const NOT_LOADED = "The ayahs did not load. Try again.";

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

/** A caption's machine translation, when the track shows one. */
export function machineTranslationOn(caption: LectureCaption, track: CaptionTrack): string | undefined {
  if (track !== "translated" || !needsTranslation(caption)) return undefined;
  return caption.translation?.trim() || undefined;
}

/** What a caption shows on a track, as lines: the ayah's verified text always, never the transcript. */
export function captionLines(caption: LectureCaption, track: CaptionTrack, library: AyahLibrary): string[] {
  if (!caption.quote) return [caption.text, machineTranslationOn(caption, track) ?? ""];
  const ayah = quoteText(caption.quote, library);
  if (!ayah || (track === "translated" && !ayah.translation)) throw new Error(NOT_LOADED);
  return [ayah.arabic, track === "translated" ? ayah.translation! : "", `(${ayah.reference})`];
}

/** The whole track as a file, the machine translation labelled where it starts. */
export function captionsToSrt(captions: LectureCaption[], track: CaptionTrack, library: AyahLibrary): string {
  const firstTranslated = captions.find((caption) => machineTranslationOn(caption, track));
  return toSrt(
    captions.map((caption) => {
      const label = caption === firstTranslated ? `[${MACHINE_TRANSLATION}]` : "";
      return { ...caption, text: [label, ...captionLines(caption, track, library)].join("\n") };
    }),
  );
}
