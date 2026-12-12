// ─────────────────────────────────────────────────────────────────────────
// Domain types — the shared contract for the whole app.
// ─────────────────────────────────────────────────────────────────────────

/** Lightweight surah metadata (for the library grid + pickers). */
import type { Branding } from "@/lib/branding/branding";
import type { PlatformId } from "@/lib/platforms";

export interface SurahMeta {
  /** 1‑114 */
  number: number;
  /** Arabic name, e.g. "الفاتحة" */
  nameArabic: string;
  /** Latinised simple name, e.g. "Al-Fatihah" */
  nameSimple: string;
  /** Translated meaning, e.g. "The Opener" */
  nameEnglish: string;
  versesCount: number;
  revelationPlace: "makkah" | "madinah";
}

/**
 * Waqf (pause) sign printed after a word. Indo-Pak names in brackets.
 * - `lazim`    ۘ (م)   stopping is required
 * - `mutlaq`   ؕ (ط)   a normal, complete stop
 * - `qili`     ۗ       stopping is preferred
 * - `jaiz`     ۚ (ج)   stopping is permitted
 * - `sila`     ۖ (صلی) continuing is preferred, stopping allowed
 * - `muanaqa`  ۛ       paired marks: stop at one of the two, not both
 * - `la`       ۙ (لا)  do not stop here
 */
export type WaqfMark = "lazim" | "mutlaq" | "qili" | "jaiz" | "sila" | "muanaqa" | "la";

/** How the Arabic is written: Madinah mushaf Uthmani, South Asian Indo-Pak, or the printed mushaf's own glyphs. */
export type ArabicScript = "uthmani" | "indopak" | "mushaf";

/** One word, or an ayah's end sign, as each script writes it. */
export interface ScriptText {
  uthmani: string;
  indopak: string;
  /** Its glyph in the font of its mushaf page. */
  mushaf: string;
  mushafPage: number;
  /** An ayah's end sign rather than a word. */
  isAyahEnd?: boolean;
}

/** A single word inside an ayah. */
export interface AyahWord {
  position: number;
  /** Plain Uthmani text, used to match recitations to the words. */
  textUthmani: string;
  script?: ScriptText;
  transliteration?: string;
  translation?: string;
  /** Pause sign printed after this word, if any. */
  stopMark?: WaqfMark;
}

/**
 * A playable passage: whole ayahs `fromAyah..toAyah`, optionally trimmed to
 * start at `startWord` of the first ayah and end at `endWord` of the last
 * (1-based word positions; omitted = the whole ayah).
 */
export interface PassageRange {
  fromAyah: number;
  toAyah: number;
  startWord?: number;
  endWord?: number;
}

/**
 * Per-word timing within an ayah: `[wordPosition, fromMs, toMs]`.
 * This is the Quran.com `segments` shape (gapless `chapter_recitations`).
 */
export type WordSegment = [position: number, fromMs: number, toMs: number];

/** An ayah with its text and (optionally) the active translation. */
export interface Ayah {
  /** Ayah number within its surah (1-based). */
  number: number;
  /** Global verse key, e.g. "2:255". */
  verseKey: string;
  /** Uthmani Arabic text. */
  arabic: string;
  words?: AyahWord[];
  /** The ayah's end sign, with its number. */
  end?: ScriptText;
  /** Plain-text translation for the active translation resource. */
  translation?: string;
}

/** A word as it was recited, repeats included: verse key, 1-based word position, start and end (ms). */
export type SpokenWord = [verseKey: string, position: number, startMs: number, endMs: number];

/** Timing for one ayah against an audio track. */
export interface VerseTiming {
  verseKey: string;
  /** Ayah number within surah. */
  number: number;
  startMs: number;
  endMs: number;
  /** Optional per-word segments for karaoke-style highlighting. */
  words?: WordSegment[];
}

/** A reciter / recitation style (Quran.com recitation resource). */
export interface Reciter {
  id: number;
  name: string;
  style?: string;
}

/** A translation resource (Quran.com translation resource). */
export interface TranslationResource {
  id: number;
  name: string;
  authorName: string;
  /** Lowercased language name, e.g. "english", "french". */
  languageName: string;
  slug?: string;
}

// ─── Studio / rendering ────────────────────────────────────────────────────

export type AspectRatio = "16:9" | "9:16" | "1:1" | "4:5";

/** Output resolution tier (vertical-pixel class of the 16:9 reference). */
export type ExportResolution = "720p" | "1080p" | "1440p" | "2160p";

export type TextSplit = "ayah" | "phrase";

export type TranslationFont = "sans" | "cinzel";

/** Fade settings for one end (in or out) of the audio timeline. */
export interface AudioFade {
  /** Total fade length in ms (0 = no fade). */
  durationMs: number;
  /**
   * How much of `durationMs` overlaps the recited audio (0..durationMs).
   * The remainder (`durationMs - overlapMs`) sits in the audio before the
   * recitation starts (fade-in) or after it ends (fade-out), padded with
   * silence if that falls outside the recording.
   */
  overlapMs: number;
}

export interface AudioFadeConfig {
  fadeIn: AudioFade;
  fadeOut: AudioFade;
}

export type ArchiveMosque = "makkah" | "madinah";

export interface ArchiveRecitationRef {
  mosque: ArchiveMosque;
  year: number;
}

/** One uncut audio/video recording loaded into the Studio. */
export interface StudioSource {
  id: string;
  kind: "reciter" | "custom" | "archive";
  /** Playable URL (local blob URL or CORS-clean proxied URL). */
  url: string;
  /** Where to load the audio again when `url` is a local copy of it. */
  remoteUrl?: string;
  name: string;
  reciterId?: number;
  archiveCredit?: {
    label: string;
    url: string;
    mosque: ArchiveMosque;
    year: number;
  };
  /** Full source recording duration in ms, once metadata loads. */
  durationMs?: number;
  /** All known/detected ayah timings in the full original recording. */
  availableTimings: VerseTiming[];
  /** Every word heard, in order, when the recording was transcribed. */
  spoken?: SpokenWord[];
  /** The recording's ayah times were published with it, not found by listening. */
  hasPublishedTimes?: boolean;
}

/**
 * One editable ayah segment on the Studio timeline.
 * Duplicate verse keys (repeats) and mixed sources (combined clips) are supported.
 */
export interface TimelineSegment {
  id: string;
  sourceId: string;
  verseKey: string;
  surah: number;
  ayah: number;
  /** Absolute start time inside `sourceId` (ms). */
  startMs: number;
  /** Absolute end time inside `sourceId` (ms). */
  endMs: number;
  /** Optional 1-based word trim inside this ayah. */
  startWord?: number | null;
  endWord?: number | null;
  /** Optional per-word timings (absolute ms in `sourceId`). */
  words?: WordSegment[];
  /** Optional clip group ID so combined clips remain visually grouped and separated at cuts. */
  clipId?: string;
}

export interface BackgroundAsset {
  id: string;
  source: "pexels" | "upload";
  type: "video" | "photo";
  /** Poster/thumbnail image URL. */
  previewImage: string;
  /** Playable mp4 (video) or full image URL. For uploads, an object URL. */
  url: string;
  width: number;
  height: number;
  durationSec?: number;
  author?: string;
  authorUrl?: string;
  /** The provider's web page for the asset (for attribution links). */
  sourceUrl?: string;
  /**
   * Play the video in step with the recitation instead of looping it: at
   * recitation-audio time `t` seconds the frame shown is the video's frame at
   * `syncOffsetSec + t`. Set for clips cut from a recorded recitation video.
   */
  syncOffsetSec?: number;
}

/** A background on the timeline. Clips play one after another. */
export interface BackgroundClip {
  id: string;
  background: BackgroundAsset;
  /** How long it plays, when changed from its own length. */
  durationMs?: number;
}

export interface StudioConfig {
  reciterId: number;
  /** When set, streams Haramain Taraweeh for this mosque and Hijri year instead of a Quran.com reciter. */
  archiveRecitation: ArchiveRecitationRef | null;
  aspectRatio: AspectRatio;
  /** Where the video will be posted, when chosen. */
  platform?: PlatformId;
  /** Output resolution tier (applied on top of the aspect ratio at export). */
  resolution: ExportResolution;
  /** Arabic font size in px, expressed at the 1080-wide reference canvas. */
  arabicSize: number;
  arabicScript: ArabicScript;
  /** Arabic line height, as a multiple of `arabicSize`. */
  lineSpacing: number;
  /** How much text is on screen at once: a whole ayah, or what is said between two pauses. */
  textSplit: TextSplit;
  showArabic: boolean;
  showTranslation: boolean;
  /** Color the word being said. */
  highlightWords: boolean;
  /** Hex color of the word being said. */
  highlightColor: string;
  /** Show the surah and ayah number in the footer. */
  showReference: boolean;
  /** Close the video with an invitation to make one. */
  showEndScreen: boolean;
  /** Logo and end screen text. Null is AyahTV's; undefined, the account's own once it loads. */
  branding?: Branding | null;
  translationId: number;
  /** Who reads the translation after each ayah. Off when missing. */
  spokenVoiceId?: string | null;
  translationSize: number;
  translationFont: TranslationFont;
  /** Hex colour, e.g. "#ffffff". */
  textColor: string;
  /** How dark the shadow behind the text is, 0‑1. */
  shadowOpacity: number;
  /** Softness of the shadow's edge, in px at the 1080-wide reference canvas. */
  shadowBlur: number;
  /** How far the shadow reaches past the letters, in the same px. */
  shadowSpread: number;
  /** Dark overlay opacity, 0‑1. */
  overlayOpacity: number;
  backgrounds: BackgroundClip[];
  /** Start the backgrounds over until the video ends. */
  loopBackgrounds: boolean;
  /** Audio fade-in and fade-out with adjustable pre-speech / overlap split. */
  fades: AudioFadeConfig;
}

/** Where the recitation audio comes from. */
export interface AudioSource {
  kind: "reciter" | "custom";
  /** Full mp3 URL (reciter) or object URL (custom upload). */
  url: string;
  /** Original filename, for custom uploads. */
  name?: string;
}

/**
 * Everything the Studio needs to preview + render: the verses, their text,
 * their timings, the audio, and the visual config.
 */
export interface StudioProject {
  surah: SurahMeta;
  /** Selected ayahs, in order, with text + timing. */
  verses: Array<Ayah & { timing: VerseTiming }>;
  audio: AudioSource;
  config: StudioConfig;
  title?: string;
}

// ─── AI alignment (custom audio) ───────────────────────────────────────────

export interface AlignmentWord {
  text: string;
  startMs: number;
  endMs: number;
  confidence?: number;
}

/** One continuous stretch of a recording: a surah, an ayah span, its timings. */
export interface RecitedPassage {
  surah: number;
  fromAyah: number;
  toAyah: number;
  verses: VerseTiming[];
}

export interface AlignmentResult {
  /** Per-ayah boundaries derived from the alignment. */
  verses: VerseTiming[];
  /** The surah + ayah span the timings cover (detected when not supplied). */
  passage?: { surah: number; fromAyah: number; toAyah: number };
  /**
   * Every passage recited, in recording order (detection mode). A recording
   * that moves through several surahs has several; `verses`/`passage` mirror
   * the first.
   */
  passages?: RecitedPassage[];
  provider: "openrouter" | "assemblyai" | "mock";
  /** Every Quran word heard, in order, repeats included. */
  spoken?: SpokenWord[];
  /** Raw ASR words (debugging / manual adjustment). */
  raw?: AlignmentWord[];
  /** Low-confidence / fallback notices to surface to the user. */
  warnings?: string[];
}
