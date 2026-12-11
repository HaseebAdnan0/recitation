// ─────────────────────────────────────────────────────────────────────────
// Shared contract for the recordings library. The audio itself stays on the
// source's own server; we only hold the links.
// ─────────────────────────────────────────────────────────────────────────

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
export type RecordingFeel = "moving" | "humble" | "beautiful";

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
  feels: RecordingFeel[];
  /** Which complete Quran a `mushaf` recording belongs to. */
  set: string | null;
  audioUrl: string;
  bytes: number | null;
  /** The recording's page on the source site. */
  pageUrl: string;
}

export const RECORDING_RECITERS: Record<string, string> = {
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

export const RECORDING_TABS = [
  { value: "highlights", label: "Highlights", kinds: ["highlight"] },
  { value: "ramadan", label: "Ramadan", kinds: ["full-night", "full-surah", "taraweeh", "dua"] },
  { value: "prayers", label: "Prayers", kinds: ["prayer"] },
  { value: "quran", label: "Full Quran", kinds: ["mushaf"] },
  { value: "more", label: "More", kinds: ["release", "monthly-mix", "sermon", "talk", "visit"] },
] as const satisfies ReadonlyArray<{ value: string; label: string; kinds: readonly RecordingKind[] }>;

export type RecordingTab = (typeof RECORDING_TABS)[number]["value"];

export const KIND_LABELS: Record<RecordingKind, string> = {
  highlight: "Highlight",
  "full-night": "Full night",
  "full-surah": "Full surah",
  dua: "Dua",
  taraweeh: "Taraweeh",
  prayer: "Prayer",
  mushaf: "Full Quran",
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

export const FEEL_LABELS: Record<RecordingFeel, string> = {
  moving: "Moving",
  humble: "Humble",
  beautiful: "Beautiful",
};

export interface RecordingQuery {
  tab: RecordingTab;
  reciter?: string;
  kind?: string;
  surah?: number;
  year?: number;
  prayer?: string;
  feel?: string;
  set?: string;
  search?: string;
  page: number;
}

export interface RecordingListResponse {
  results: Recording[];
  total: number;
  hasMore: boolean;
  /** Filter choices that exist within the tab, for the chosen reciter. */
  options: {
    reciters: string[];
    kinds: RecordingKind[];
    surahs: number[];
    years: number[];
    sets: string[];
  };
}
