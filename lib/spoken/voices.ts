import type { StudioConfig } from "@/lib/types";

/** A published recording of someone reading a translation, one file for each ayah. */
export interface SpokenVoice {
  id: string;
  name: string;
  /** The translation it reads, word for word. */
  translationId: number;
  folder: string;
}

const RECORDINGS_URL = "https://everyayah.com/data";

/** Only recordings checked against the published text of their translation. */
export const SPOKEN_VOICES: readonly SpokenVoice[] = [
  { id: "ibrahim-walk", name: "Ibrahim Walk", translationId: 20, folder: "English/Sahih_Intnl_Ibrahim_Walk_192kbps" },
  { id: "shamshad-ali-khan", name: "Shamshad Ali Khan", translationId: 234, folder: "translations/urdu_shamshad_ali_khan_46kbps" },
];

export function voicesFor(translationId: number): SpokenVoice[] {
  return SPOKEN_VOICES.filter((voice) => voice.translationId === translationId);
}

/** The voice to use, unless it reads another translation than the one on screen. */
export function voiceOf({ spokenVoiceId, translationId }: Pick<StudioConfig, "spokenVoiceId" | "translationId">): SpokenVoice | null {
  return voicesFor(translationId).find(({ id }) => id === spokenVoiceId) ?? null;
}

export function recordingUrl({ folder }: SpokenVoice, verseKey: string): string {
  const file = verseKey
    .split(":")
    .map((part) => part.padStart(3, "0"))
    .join("");
  return `${RECORDINGS_URL}/${folder}/${file}.mp3`;
}
