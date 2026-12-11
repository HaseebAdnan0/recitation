// The library's reciters, most popular first: SERVER ONLY.

import { CATALOG, findRecording } from "@/lib/recordings/catalog";
import { likedReciter, reciterLikeId, type ReciterSummary, type RecordingLike } from "@/lib/recordings/types";

type Likes = Map<string, RecordingLike>;

const RECORDING_COUNTS = new Map<string, number>();
for (const { reciter } of CATALOG) RECORDING_COUNTS.set(reciter, (RECORDING_COUNTS.get(reciter) ?? 0) + 1);

/** Widely known reciters, listed first until likes say otherwise. */
const WELL_KNOWN = [
  "yasser-al-dosari", "abdulrahman-al-sudais", "mp3quran-123", "maher-al-muaiqly", "saud-al-shuraim", "mp3quran-30",
  "mp3quran-51", "mp3quran-112", "mp3quran-118", "nasser-al-qatami", "bandar-baleelah", "abdullah-al-juhany",
  "mp3quran-5", "mp3quran-4", "muhammad-al-luhaidan", "khalid-al-jaleel", "badr-al-turki", "mp3quran-253",
  "mp3quran-221", "mp3quran-12", "mp3quran-89", "mp3quran-81", "abdullah-ali-jabir", "muhammad-ayyub",
  "makkah-imams", "madinah-imams",
];

function fameRank(id: string): number {
  const rank = WELL_KNOWN.indexOf(id);
  return rank === -1 ? WELL_KNOWN.length : rank;
}

export function isReciter(id: string): boolean {
  return RECORDING_COUNTS.has(id);
}

/** Likes on each reciter and on their recordings, together. */
function popularity(likes: Likes): Map<string, number> {
  const totals = new Map<string, number>();
  for (const [id, { count }] of likes) {
    const reciter = likedReciter(id) ?? findRecording(id)?.reciter;
    if (reciter) totals.set(reciter, (totals.get(reciter) ?? 0) + count);
  }
  return totals;
}

/** Sorts reciters by popularity, then by fame, then by how many recordings they have. */
export function byPopularity(likes: Likes): (a: string, b: string) => number {
  const totals = popularity(likes);
  return (a, b) =>
    (totals.get(b) ?? 0) - (totals.get(a) ?? 0) ||
    fameRank(a) - fameRank(b) ||
    (RECORDING_COUNTS.get(b) ?? 0) - (RECORDING_COUNTS.get(a) ?? 0);
}

export function listReciters(likes: Likes | null): ReciterSummary[] {
  return [...RECORDING_COUNTS.keys()].sort(byPopularity(likes ?? new Map())).map((id) => ({
    id,
    recordings: RECORDING_COUNTS.get(id) ?? 0,
    like: likes && (likes.get(reciterLikeId(id)) ?? { count: 0, mine: false }),
  }));
}
