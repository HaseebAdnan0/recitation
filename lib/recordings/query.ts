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

function matchesFilters(recording: Recording, filters: RecordingFilters, except?: RecordingFilter): boolean {
  return RECORDING_FILTERS.every((filter) => {
    const wanted = filters[filter];
    return !wanted || filter === except || valuesOf(recording, filter).includes(wanted);
  });
}

function countOptions(recordings: Recording[], filter: RecordingFilter): RecordingOption[] {
  const counts = new Map<string, number>();
  for (const recording of recordings) {
    for (const value of valuesOf(recording, filter)) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts].map(([value, count]) => ({ value, count }));
}

export function queryRecordings(all: Recording[], { id, filters, search, sort, page, likes }: RecordingQuery): Omit<RecordingListResponse, "likes"> {
  const words = searchKey(search ?? "").split(" ").filter(Boolean);
  const known = id ? all.filter((r) => r.id === id) : all;
  const searched = words.length > 0 ? known.filter((r) => matchesSearch(r, words)) : known;

  const matches = searched.filter((r) => matchesFilters(r, filters));
  // A complete Quran is already in surah order.
  if (filters.type !== "surah") matches.sort(byDate);
  if (sort === "popular") {
    const likeCount = ({ id }: Recording) => likes?.get(id)?.count ?? 0;
    matches.sort((a, b) => likeCount(b) - likeCount(a));
  }

  const start = (page - 1) * PAGE_SIZE;
  const optionsFor = (filter: RecordingFilter) =>
    countOptions(searched.filter((r) => matchesFilters(r, filters, filter)), filter);
  return {
    results: matches.slice(start, start + PAGE_SIZE),
    total: matches.length,
    hasMore: start + PAGE_SIZE < matches.length,
    options: {
      type: optionsFor("type"),
      reciter: optionsFor("reciter"),
      year: optionsFor("year"),
      prayer: optionsFor("prayer"),
      surah: optionsFor("surah"),
      set: optionsFor("set"),
    },
  };
}
