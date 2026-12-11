// ─────────────────────────────────────────────────────────────────────────
// Quran.com API v4 client (legacy public host — no auth, CORS-open).
// Browser-callable directly. Static snapshots in /data are used as the
// source of truth for surah/reciter/translation lists (resilient to outages).
// ─────────────────────────────────────────────────────────────────────────

import type {
  Ayah,
  AyahWord,
  Reciter,
  ScriptText,
  SurahMeta,
  TranslationResource,
  VerseTiming,
  WordSegment,
} from "@/lib/types";
import { cleanTranslation } from "@/lib/utils";
import { readStopMark } from "@/lib/quran/waqf";
import { SURAHS } from "@/data/surahs";
import { RECITERS } from "@/data/reciters";
import { TRANSLATIONS } from "@/data/translations";

const BASE = "https://api.quran.com/api/v4";

/** Default English translation: Saheeh International. */
export const DEFAULT_TRANSLATION_ID = 20;
/** Default reciter: Mishari al-Afasy (most complete segment data). */
export const DEFAULT_RECITER_ID = 7;

const memCache = new Map<string, unknown>();

async function fetchJson<T>(path: string, { retries = 3 } = {}): Promise<T> {
  if (memCache.has(path)) return memCache.get(path) as T;
  const url = `${BASE}${path}`;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      // Transient: 5xx, plus 429 (rate limited) and 408 (request timeout).
      // These get the same backoff/retry; other 4xx are hard errors.
      if (res.status >= 500 || res.status === 429 || res.status === 408) {
        throw new Error(`HTTP ${res.status}`);
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
      const json = (await res.json()) as T;
      memCache.set(path, json);
      return json;
    } catch (err) {
      lastErr = err;
      // Exponential backoff for transient 5xx / 429 / 408 on the legacy host.
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 250 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`Failed to fetch ${path}`);
}

// ─── Static lists ──────────────────────────────────────────────────────────

export function getSurahs(): SurahMeta[] {
  return SURAHS;
}

export function getSurah(number: number): SurahMeta | undefined {
  return SURAHS.find((s) => s.number === number);
}

export function getReciters(): Reciter[] {
  return RECITERS;
}

/** A reciter's name with the recitation style, such as "Al-Husary (Muallim)". */
export function reciterLabel(reciter: Reciter): string {
  return reciter.style ? `${reciter.name} (${reciter.style})` : reciter.name;
}

export function getReciter(id: number): Reciter | undefined {
  return RECITERS.find((r) => r.id === id);
}

export function getTranslations(): TranslationResource[] {
  return TRANSLATIONS;
}

export function getTranslation(id: number): TranslationResource | undefined {
  return TRANSLATIONS.find((t) => t.id === id);
}

/** Translation resources grouped by language, English first. */
export function getTranslationsByLanguage(): Array<{
  language: string;
  items: TranslationResource[];
}> {
  const map = new Map<string, TranslationResource[]>();
  for (const t of TRANSLATIONS) {
    const arr = map.get(t.languageName) ?? [];
    arr.push(t);
    map.set(t.languageName, arr);
  }
  const langs = [...map.keys()].sort((a, b) => {
    if (a === "english") return -1;
    if (b === "english") return 1;
    return a.localeCompare(b);
  });
  return langs.map((language) => ({
    language,
    items: map.get(language)!.sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

// ─── Verses + translation ──────────────────────────────────────────────────

interface RawWord {
  position: number;
  char_type_name: string;
  text_uthmani?: string;
  text_indopak?: string;
  text_qpc_hafs?: string;
  code_v2?: string;
  v2_page?: number;
  text?: string;
  translation?: { text: string };
  transliteration?: { text: string };
}
interface RawVerse {
  verse_number: number;
  verse_key: string;
  text_uthmani?: string;
  words?: RawWord[];
  translations?: Array<{ resource_id: number; text: string }>;
}
interface VersesResponse {
  verses: RawVerse[];
  pagination: { next_page: number | null; total_pages: number };
}

const WORD = "word";
const AYAH_END = "end";

function scriptText(w: RawWord): ScriptText | undefined {
  if (!w.text_qpc_hafs || !w.text_indopak || !w.code_v2 || !w.v2_page) return undefined;
  return { uthmani: w.text_qpc_hafs, indopak: w.text_indopak, mushaf: w.code_v2, mushafPage: w.v2_page };
}

function mapWords(raw?: RawWord[]): AyahWord[] | undefined {
  if (!raw) return undefined;
  return raw
    .filter((w) => w.char_type_name === WORD)
    .map((w) => ({
      position: w.position,
      textUthmani: w.text_uthmani ?? w.text ?? "",
      script: scriptText(w),
      translation: w.translation?.text,
      transliteration: w.transliteration?.text,
      stopMark: readStopMark(w.text_uthmani, w.text_indopak),
    }));
}

function mapEnd(raw?: RawWord[]): ScriptText | undefined {
  const end = raw?.find((w) => w.char_type_name === AYAH_END);
  const text = end && scriptText(end);
  return text && { ...text, isAyahEnd: true };
}

/**
 * Full ayahs for a chapter: Uthmani text + (optional) translation + words.
 * Paginates internally to return every verse.
 */
export async function getChapterVerses(
  chapter: number,
  opts: { translationId?: number; words?: boolean } = {},
): Promise<Ayah[]> {
  const { translationId = DEFAULT_TRANSLATION_ID, words = false } = opts;
  const out: Ayah[] = [];
  let page: number | null = 1;
  while (page) {
    const params = new URLSearchParams({
      fields: "text_uthmani",
      per_page: "50",
      page: String(page),
    });
    if (translationId) params.set("translations", String(translationId));
    if (words) {
      params.set("words", "true");
      // Indo-Pak text also carries the لا sign on ayah ends that Uthmani leaves out.
      params.set("word_fields", "text_uthmani,text_indopak,text_qpc_hafs,code_v2,v2_page");
    }
    const data: VersesResponse = await fetchJson<VersesResponse>(
      `/verses/by_chapter/${chapter}?${params.toString()}`,
    );
    for (const v of data.verses) {
      out.push({
        number: v.verse_number,
        verseKey: v.verse_key,
        arabic: v.text_uthmani ?? "",
        words: words ? mapWords(v.words) : undefined,
        end: words ? mapEnd(v.words) : undefined,
        translation: v.translations?.[0]?.text
          ? cleanTranslation(v.translations[0].text)
          : undefined,
      });
    }
    page = data.pagination.next_page;
  }
  return out;
}

interface AllVersesResponse {
  verses: Array<{ verse_key: string; text_uthmani: string }>;
}

/** Every ayah of the Qur'an (Uthmani text), in mushaf order. One request. */
export async function getAllVerses(): Promise<Array<{ verseKey: string; arabic: string }>> {
  const data = await fetchJson<AllVersesResponse>("/quran/verses/uthmani");
  return data.verses.map((v) => ({ verseKey: v.verse_key, arabic: v.text_uthmani }));
}

/**
 * Just the translation text for a chapter, keyed by ayah number — for fast
 * translation switching without refetching Arabic/words.
 */
export async function getChapterTranslation(
  chapter: number,
  translationId: number,
): Promise<Map<number, string>> {
  const result = new Map<number, string>();
  let page: number | null = 1;
  while (page) {
    const params = new URLSearchParams({
      translations: String(translationId),
      per_page: "50",
      page: String(page),
      fields: "verse_key",
    });
    const data: VersesResponse = await fetchJson<VersesResponse>(
      `/verses/by_chapter/${chapter}?${params.toString()}`,
    );
    for (const v of data.verses) {
      const text = v.translations?.[0]?.text;
      if (text) result.set(v.verse_number, cleanTranslation(text));
    }
    page = data.pagination.next_page;
  }
  return result;
}

// ─── Audio + segment timestamps ────────────────────────────────────────────

interface RawTimestamp {
  verse_key: string;
  timestamp_from: number;
  timestamp_to: number;
  segments?: WordSegment[];
}
interface ChapterAudioResponse {
  audio_file: {
    audio_url: string;
    timestamps?: RawTimestamp[];
  };
}

export interface ChapterAudio {
  audioUrl: string;
  /** Per-ayah timing relative to the full-surah mp3. */
  timings: VerseTiming[];
}

/**
 * Full-surah mp3 URL + per-ayah timings (with word segments) for a reciter.
 * Timings are absolute offsets within the full-surah audio file.
 */
export async function getChapterAudio(
  reciterId: number,
  chapter: number,
): Promise<ChapterAudio> {
  const data = await fetchJson<ChapterAudioResponse>(
    `/chapter_recitations/${reciterId}/${chapter}?segments=true`,
  );
  const timings: VerseTiming[] = (data.audio_file.timestamps ?? []).map((t) => ({
    verseKey: t.verse_key,
    number: Number(t.verse_key.split(":")[1]),
    startMs: t.timestamp_from,
    endMs: t.timestamp_to,
    words: t.segments,
  }));
  return { audioUrl: data.audio_file.audio_url, timings };
}
