import {
  RECORDING_FILTERS,
  RECORDING_RECITERS,
  RECORDING_TYPES,
  type Recording,
  type RecordingFilter,
  type RecordingFilters,
  type RecordingKind,
  type RecordingListResponse,
  type RecordingOption,
  type RecordingQuery,
} from "@/lib/recordings/types";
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

const searchKeys = new WeakMap<Recording, string>();

function searchKeyOf(recording: Recording): string {
  const known = searchKeys.get(recording);
  if (known !== undefined) return known;
  const surahNames = recording.surahs.map((n) => getSurah(n)?.nameSimple ?? "").join(" ");
  const key = searchKey(`${recording.title} ${surahNames} ${RECORDING_RECITERS[recording.reciter] ?? ""}`);
  searchKeys.set(recording, key);
  return key;
}

function matchesSearch(recording: Recording, words: string[]): boolean {
  const haystack = searchKeyOf(recording);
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

const TYPE_OF_KIND = new Map<RecordingKind, string>(
  Object.entries(RECORDING_TYPES).flatMap(([type, { kinds }]) =>
    kinds.map((kind): [RecordingKind, string] => [kind, type]),
  ),
);

const FILTER_VALUES: Record<RecordingFilter, (recording: Recording) => unknown[]> = {
  type: (r) => [TYPE_OF_KIND.get(r.kind)],
  reciter: (r) => [r.reciter],
  year: (r) => [r.year],
  prayer: (r) => [r.prayer],
  surah: (r) => r.surahs,
  set: (r) => [r.set],
};

function valuesOf(recording: Recording, filter: RecordingFilter): string[] {
  return FILTER_VALUES[filter](recording).filter(Boolean).map(String);
}

type FilterCounts = Record<RecordingFilter, Map<string, number>>;

/** Recordings matching every filter, and what each filter could be set to given the others. */
function applyFilters(recordings: Recording[], filters: RecordingFilters) {
  const active = RECORDING_FILTERS.filter((filter) => filters[filter]);
  const counts = Object.fromEntries(RECORDING_FILTERS.map((filter) => [filter, new Map()])) as FilterCounts;
  const count = (recording: Recording, filter: RecordingFilter) => {
    for (const value of valuesOf(recording, filter)) counts[filter].set(value, (counts[filter].get(value) ?? 0) + 1);
  };

  const matches: Recording[] = [];
  for (const recording of recordings) {
    const failed = active.filter((filter) => !valuesOf(recording, filter).includes(filters[filter] ?? ""));
    if (failed.length > 1) continue;
    if (failed.length === 1) {
      count(recording, failed[0]);
      continue;
    }
    matches.push(recording);
    for (const filter of RECORDING_FILTERS) count(recording, filter);
  }
  return { matches, counts };
}

function toOptions(counts: Map<string, number>): RecordingOption[] {
  return [...counts].map(([value, count]) => ({ value, count }));
}

export function queryRecordings(all: Recording[], { id, filters, search, sort, page, likes }: RecordingQuery): Omit<RecordingListResponse, "likes"> {
  const words = searchKey(search ?? "").split(" ").filter(Boolean);
  const known = id ? all.filter((r) => r.id === id) : all;
  const searched = words.length > 0 ? known.filter((r) => matchesSearch(r, words)) : known;

  const { matches, counts } = applyFilters(searched, filters);
  // A complete Quran is already in surah order.
  if (filters.type !== "surah") matches.sort(byDate);
  if (sort === "popular") {
    const likeCount = ({ id }: Recording) => likes?.get(id)?.count ?? 0;
    matches.sort((a, b) => likeCount(b) - likeCount(a));
  }

  const start = (page - 1) * PAGE_SIZE;
  return {
    results: matches.slice(start, start + PAGE_SIZE),
    total: matches.length,
    hasMore: start + PAGE_SIZE < matches.length,
    options: {
      type: toOptions(counts.type),
      reciter: toOptions(counts.reciter),
      year: toOptions(counts.year),
      prayer: toOptions(counts.prayer),
      surah: toOptions(counts.surah),
      set: toOptions(counts.set),
    },
  };
}
