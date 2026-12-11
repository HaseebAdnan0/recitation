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
  /** Arabic title, as the source wrote it. */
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
  /** Filter choices that exist within the tab. */
  options: {
    reciters: string[];
    kinds: RecordingKind[];
    surahs: number[];
    years: number[];
    sets: string[];
  };
}
