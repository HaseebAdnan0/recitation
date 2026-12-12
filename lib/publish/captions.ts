import { getTranslation } from "@/lib/quran/api";

/** Text on screen and when the video shows it. */
export interface CaptionCue {
  startMs: number;
  endMs: number;
  text: string;
}

export interface CaptionTrack {
  /** BCP-47 language code, as YouTube expects. */
  language: string;
  name: string;
  cues: CaptionCue[];
}

const LANGUAGE_CODES: Record<string, string> = {
  albanian: "sq", amharic: "am", assamese: "as", azeri: "az", bengali: "bn", bosnian: "bs", bulgarian: "bg",
  chinese: "zh", czech: "cs", dutch: "nl", english: "en", finnish: "fi", french: "fr", german: "de",
  gujarati: "gu", hausa: "ha", hebrew: "he", hindi: "hi", indonesian: "id", italian: "it", japanese: "ja",
  kannada: "kn", kazakh: "kk", korean: "ko", kurdish: "ku", malay: "ms", malayalam: "ml", marathi: "mr",
  nepali: "ne", norwegian: "no", pashto: "ps", persian: "fa", polish: "pl", portuguese: "pt", romanian: "ro",
  russian: "ru", sindhi: "sd", somali: "so", spanish: "es", swahili: "sw", swedish: "sv", tagalog: "fil",
  tajik: "tg", tamil: "ta", tatar: "tt", telugu: "te", thai: "th", turkish: "tr", ukrainian: "uk", urdu: "ur",
  uzbek: "uz", vietnamese: "vi", yoruba: "yo",
};

function cuesOf<T>(screens: T[], times: CaptionCue[], textOf: (screen: T) => string | undefined): CaptionCue[] {
  const cues: CaptionCue[] = [];
  screens.forEach((screen, i) => {
    const text = textOf(screen)?.trim();
    const time = times[i];
    if (!text || !time) return;
    const last = cues.at(-1);
    if (last?.text === text && last.endMs >= time.startMs - 1) last.endMs = time.endMs;
    else cues.push({ startMs: time.startMs, endMs: time.endMs, text });
  });
  return cues;
}

/** Arabic and translation subtitles from the screens, timed to the video. */
export function captionTracks(
  screens: Array<{ arabic: string; translation?: string }>,
  times: Array<{ sceneStartMs: number; sceneEndMs: number }>,
  translationId: number,
): CaptionTrack[] {
  const cueTimes = times.map(({ sceneStartMs, sceneEndMs }) => ({ startMs: sceneStartMs, endMs: sceneEndMs, text: "" }));
  const translation = getTranslation(translationId);
  const translationLanguage = translation && LANGUAGE_CODES[translation.languageName];
  const tracks: CaptionTrack[] = [{ language: "ar", name: "Arabic", cues: cuesOf(screens, cueTimes, (s) => s.arabic) }];
  if (translationLanguage) {
    tracks.push({
      language: translationLanguage,
      name: translation.name,
      cues: cuesOf(screens, cueTimes, (s) => s.translation),
    });
  }
  return tracks.filter((track) => track.cues.length > 0);
}

function timestamp(ms: number): string {
  const whole = Math.max(0, Math.round(ms));
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  const hours = Math.floor(whole / 3_600_000);
  const minutes = Math.floor(whole / 60_000) % 60;
  const seconds = Math.floor(whole / 1000) % 60;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)},${pad(whole % 1000, 3)}`;
}

export function toSrt(cues: CaptionCue[]): string {
  return cues
    .map(({ startMs, endMs, text }, i) => `${i + 1}\n${timestamp(startMs)} --> ${timestamp(endMs)}\n${text}\n`)
    .join("\n");
}
