import { RECORDING_TABS, type Recording, type RecordingListResponse, type RecordingQuery } from "@/lib/recordings/types";
import { getSurah } from "@/lib/quran/api";

export const PAGE_SIZE = 24;
/** Sorts recordings with no known night after every night of Ramadan. */
const NO_NIGHT = 99;

/** Letters only, so a search matches whatever diacritics or alef form was typed. */
export function searchKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function matchesSearch(recording: Recording, words: string[]): boolean {
  const surahNames = recording.surahs.map((n) => getSurah(n)?.nameSimple ?? "").join(" ");
  const haystack = searchKey(`${recording.title} ${surahNames}`);
  return words.every((word) => haystack.includes(word));
}

/** Newest year first; nights of one Ramadan in order. The source's order breaks ties. */
function byDate(a: Recording, b: Recording): number {
  return (
    (b.year ?? 0) - (a.year ?? 0) ||
    (a.night ?? NO_NIGHT) - (b.night ?? NO_NIGHT) ||
    (b.month ?? 0) - (a.month ?? 0) ||
    (b.day ?? 0) - (a.day ?? 0)
  );
}

function distinct<T>(values: T[]): T[] {
  return [...new Set(values)];
}

export function queryRecordings(all: Recording[], query: RecordingQuery): RecordingListResponse {
  const tab = RECORDING_TABS.find((t) => t.value === query.tab) ?? RECORDING_TABS[0];
  const kinds: readonly string[] = tab.kinds;
  const inTab = all.filter((r) => kinds.includes(r.kind));
  const words = searchKey(query.search ?? "").split(" ").filter(Boolean);

  const byReciter = inTab.filter((r) => !query.reciter || r.reciter === query.reciter);
  const matches = byReciter.filter(
    (r) =>
      (!query.kind || r.kind === query.kind) &&
      (!query.surah || r.surahs.includes(query.surah)) &&
      (!query.year || r.year === query.year) &&
      (!query.prayer || r.prayer === query.prayer) &&
      (!query.feel || r.feels.some((feel) => feel === query.feel)) &&
      (!query.set || r.set === query.set) &&
      matchesSearch(r, words),
  );
  // A complete Quran is already in surah order.
  if (tab.value !== "quran") matches.sort(byDate);

  const start = (query.page - 1) * PAGE_SIZE;
  return {
    results: matches.slice(start, start + PAGE_SIZE),
    total: matches.length,
    hasMore: start + PAGE_SIZE < matches.length,
    options: {
      reciters: distinct(inTab.map((r) => r.reciter)),
      kinds: tab.kinds.filter((kind) => byReciter.some((r) => r.kind === kind)),
      surahs: distinct(byReciter.flatMap((r) => r.surahs)).sort((a, b) => a - b),
      years: distinct(byReciter.flatMap((r) => (r.year ? [r.year] : []))).sort((a, b) => b - a),
      sets: distinct(byReciter.flatMap((r) => (r.set ? [r.set] : []))),
    },
  };
}
