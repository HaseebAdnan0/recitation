import archiveOrg from "@/data/recordings/archive-org.json";
import haramain from "@/data/recordings/haramain.json";
import mp3quran from "@/data/recordings/mp3quran.json";
import yasserAlDosari from "@/data/recordings/yasser-al-dosari.json";
import { expand } from "@/lib/recordings/haramain/compact";
import type { Recording } from "@/lib/recordings/types";

const SURAH_FILE_DIGITS = 3;

const MP3QURAN: Recording[] = mp3quran.flatMap(({ id, reciter, set, folderUrl, surahs, timingsId }) =>
  surahs.map((surah) => ({
    id: `mp3quran/${id}/${surah}`,
    reciter,
    kind: "mushaf" as const,
    title: set,
    surahs: [surah],
    verses: null,
    year: null,
    month: null,
    day: null,
    night: null,
    prayer: null,
    set,
    audioUrl: `${folderUrl}${String(surah).padStart(SURAH_FILE_DIGITS, "0")}.mp3`,
    timingsId: timingsId ?? undefined,
    bytes: null,
    pageUrl: "https://www.mp3quran.net/eng",
  })),
);

export const CATALOG = [yasserAlDosari, MP3QURAN, archiveOrg, expand(haramain)].flat() as unknown as Recording[];

const BY_ID = new Map(CATALOG.map((r) => [r.id, r]));

export function findRecording(id: unknown): Recording | undefined {
  return typeof id === "string" ? BY_ID.get(id) : undefined;
}
