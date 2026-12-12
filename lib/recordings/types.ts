// ─────────────────────────────────────────────────────────────────────────
// Shared contract for the recordings library. The audio itself stays on the
// source's own server; we only hold the links.
// ─────────────────────────────────────────────────────────────────────────

import mp3quranReciters from "@/data/recordings/mp3quran-reciters.json";
import type { SpokenWord, VerseTiming } from "@/lib/types";

export type RecordingKind =
  | "highlight"
  | "full-night"
  | "full-surah"
  | "dua"
  | "taraweeh"
  | "prayer"
  | "mushaf"
  | "release"
  | "monthly-mix"
  | "sermon"
  | "talk"
  | "visit";

export type RecordingPrayer = "fajr" | "maghrib" | "isha" | "jumuah" | "eclipse" | "rain";

export interface Recording {
  /** The source's own section and id, e.g. "taraweeh/2797". */
  id: string;
  /** Key into RECORDING_RECITERS. */
  reciter: string;
  kind: RecordingKind;
  /** The source's own title, in Arabic or English. */
  title: string;
  surahs: number[];
  /** Surah, first ayah, last ayah named in the title. The audio may run past them. */
  verses: [surah: number, fromAyah: number, toAyah: number] | null;
  /** Hijri date. */
  year: number | null;
  month: number | null;
  day: number | null;
  /** Night of Ramadan. */
  night: number | null;
  prayer: RecordingPrayer | null;
  /** Which complete Quran a `mushaf` recording belongs to. */
  set: string | null;
  audioUrl: string;
  /** Set when mp3quran.net publishes when each ayah starts: its id for this Quran. */
  timingsId?: number;
  bytes: number | null;
  /** The recording's page on the source site. */
  pageUrl: string;
}

/** What is needed to open a recording in the Studio. */
export interface RecordingTimings {
  timings: VerseTiming[];
  /** Every Quran word heard, in order. Missing when the recording is too long to transcribe. */
  spoken?: SpokenWord[];
  durationMs?: number;
}

export const RECORDING_RECITERS: Record<string, string> = {
  ...mp3quranReciters,
  "yasser-al-dosari": "Yasser Al-Dosari",
  "makkah-imams": "Imams of Makkah",
  "madinah-imams": "Imams of Madinah",
  "abdulrahman-al-sudais": "Abdulrahman Al-Sudais",
  "saud-al-shuraim": "Saud Al-Shuraim",
  "abdullah-al-juhany": "Abdullah Al-Juhany",
  "maher-al-muaiqly": "Maher Al-Muaiqly",
  "bandar-baleelah": "Bandar Baleelah",
  "khalid-al-ghamdi": "Khalid Al-Ghamdi",
  "al-waleed-al-shamsan": "Al-Waleed Al-Shamsan",
  "badr-al-turki": "Badr Al-Turki",
  "hassan-bukhari": "Hassan Bukhari",
  "saleh-bin-humaid": "Saleh bin Humaid",
  "saleh-al-talib": "Saleh Al-Talib",
  "faisal-ghazzawi": "Faisal Ghazzawi",
  "usama-khayyat": "Usama Khayyat",
  "muhammad-al-subayyil": "Muhammad Al-Subayyil",
  "saleh-al-maghamsi": "Saleh Al-Maghamsi",
  "imad-hafidh": "Imad Hafidh",
  "abdulbari-al-thubaity": "Abdulbari Al-Thubaity",
  "salah-al-budair": "Salah Al-Budair",
  "abdulmohsin-al-qasim": "Abdulmohsin Al-Qasim",
  "abdullah-al-buayjan": "Abdullah Al-Buayjan",
  "ahmad-al-hudhaify": "Ahmad Al-Hudhaify",
  "ali-al-hudhaify": "Ali Al-Hudhaify",
  "ahmad-talib-hameed": "Ahmad Talib Hameed",
  "hussain-al-sheikh": "Hussain Al Ash-Sheikh",
  "khalid-al-muhanna": "Khalid Al-Muhanna",
  "muhammad-khalil-al-qari": "Muhammad Khalil Al-Qari",
  "mahmoud-al-qari": "Mahmoud Khalil Al-Qari",
  "salah-ba-uthman": "Salah Ba-Uthman",
  "muhammad-ayyub": "Muhammad Ayyub",
  "muhammad-barhaji": "Muhammad Barhaji",
  "abdullah-al-qarafi": "Abdullah Al-Qarafi",
  "nasser-al-qatami": "Nasser Al-Qatami",
  "khalid-al-jaleel": "Khalid Al-Jaleel",
  "muhammad-al-luhaidan": "Muhammad Al-Luhaidan",
  "asim-al-luhaidan": "Asim Al-Luhaidan",
  "muhammad-al-hazza": "Muhammad Al-Hazza",
  "walid-al-saeedan": "Walid Al-Saeedan",
  "abdulrahman-al-majid": "Abdulrahman Al-Majid",
  "abdulrahman-al-shahat": "Abdulrahman Al-Shahat",
  "muhammad-al-muhaisni": "Muhammad Al-Muhaisni",
  "abdulrashid-sufi": "Abdulrashid Ali Sufi",
  "ahmad-kasab": "Ahmad Kasab",
  "muhammad-husni": "Muhammad Husni",
  "abdullah-ali-jabir": "Ali Jaber",
};

/** What a listener can ask for, in the order shown. */
export const RECORDING_TYPES = {
  clip: { label: "Clips", kinds: ["highlight"] },
  salah: { label: "Salah", kinds: ["prayer"] },
  "full-taraweeh": { label: "Full Taraweeh night", kinds: ["full-night"] },
  taraweeh: { label: "Part of Taraweeh", kinds: ["taraweeh"] },
  surah: { label: "Full surahs and Quran", kinds: ["full-surah", "mushaf"] },
  dua: { label: "Dua", kinds: ["dua"] },
  compilation: { label: "Compilations", kinds: ["release", "monthly-mix"] },
  talk: { label: "Sermons and talks", kinds: ["sermon", "talk", "visit"] },
} as const satisfies Record<string, { label: string; kinds: readonly RecordingKind[] }>;

export type RecordingType = keyof typeof RECORDING_TYPES;

export const KIND_LABELS: Record<RecordingKind, string> = {
  highlight: "Clip",
  "full-night": "Full night",
  "full-surah": "Full surah",
  dua: "Dua",
  taraweeh: "Taraweeh",
  prayer: "Salah",
  mushaf: "Full surah",
  release: "Compilation",
  "monthly-mix": "Monthly mix",
  sermon: "Sermon",
  talk: "Talk",
  visit: "Visit abroad",
};

export const PRAYER_LABELS: Record<RecordingPrayer, string> = {
  fajr: "Fajr",
  maghrib: "Maghrib",
  isha: "Isha",
  jumuah: "Jumuah",
  eclipse: "Eclipse prayer",
  rain: "Prayer for rain",
};

export const RECORDING_FILTERS = ["type", "reciter", "year", "prayer", "surah", "set"] as const;
export type RecordingFilter = (typeof RECORDING_FILTERS)[number];
export type RecordingFilters = Partial<Record<RecordingFilter, string>>;

/** Reciters are liked like recordings, under an id of their own. */
const RECITER_LIKE_PREFIX = "reciter/";

export function reciterLikeId(reciter: string): string {
  return `${RECITER_LIKE_PREFIX}${reciter}`;
}

/** The reciter a like is for, or null when it is for a recording. */
export function likedReciter(likeId: string): string | null {
  return likeId.startsWith(RECITER_LIKE_PREFIX) ? likeId.slice(RECITER_LIKE_PREFIX.length) : null;
}

export function reciterPath(reciter: string): string {
  return `/recordings/reciters/${reciter}`;
}

/** A reciter in the list of all reciters. */
export interface ReciterSummary {
  id: string;
  recordings: number;
  /** Null when likes are unavailable. */
  like: RecordingLike | null;
}

export type RecordingSort = "newest" | "popular";

export interface RecordingLike {
  count: number;
  /** Whether the current viewer is one of them. */
  mine: boolean;
}

export interface RecordingQuery {
  /** Just this recording. */
  id?: string;
  filters: RecordingFilters;
  search?: string;
  sort?: RecordingSort;
  page: number;
  likes?: Map<string, RecordingLike>;
}

/** A filter choice and how many recordings it would show. */
export interface RecordingOption {
  value: string;
  count: number;
}

export interface RecordingListResponse {
  results: Recording[];
  total: number;
  hasMore: boolean;
  /** Choices for each filter, given what the other filters are set to. */
  options: Record<RecordingFilter, RecordingOption[]>;
  /** Likes on these results, by recording id. Null when likes are unavailable. */
  likes: Record<string, RecordingLike> | null;
}
