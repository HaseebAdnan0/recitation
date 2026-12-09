// ─────────────────────────────────────────────────────────────────────────
// Haramain Taraweeh catalog (Makkah & Madinah by Hijri year on archive.org).
// Streams directly from Internet Archive with credit; no audio copies stored.
// ─────────────────────────────────────────────────────────────────────────

import type { ArchiveMosque, ArchiveRecitationRef } from "@/lib/types";

export interface ArchiveCollection {
  mosque: ArchiveMosque;
  year: number;
  /** Primary Internet Archive item identifier. */
  itemId: string;
  /** Optional fallback identifier if the primary item is missing a surah file. */
  fallbackItemId?: string;
}

export const ARCHIVE_MOSQUES: Array<{ id: ArchiveMosque; label: string }> = [
  { id: "makkah", label: "Makkah" },
  { id: "madinah", label: "Madinah" },
];

export const ARCHIVE_YEARS = [1447, 1446, 1445, 1444, 1443, 1442, 1441, 1440] as const;

const MAKKAH_ITEMS: Record<number, { itemId: string; fallbackItemId?: string }> = {
  1447: { itemId: "MakkahTaraweeh1447" },
  1446: { itemId: "MakkahTaraweeh1446fixed", fallbackItemId: "MakkahTaraweeh1446" },
  1445: { itemId: "MakkahTaraweeh1445" },
  1444: { itemId: "MakkahTaraweeh1444" },
  1443: { itemId: "MakkahTaraweeh1443" },
  1442: { itemId: "MakkahTaraweeh1442" },
  1441: { itemId: "MakkahTaraweehTahajjud1441", fallbackItemId: "MakkahTaraweeh1441" },
  1440: { itemId: "MakkahTaraweeh1440" },
};

const MADINAH_ITEMS: Record<number, { itemId: string; fallbackItemId?: string }> = {
  1447: { itemId: "MadeenahTaraweeh1447" },
  1446: { itemId: "MadeenahTaraweeh1446" },
  1445: { itemId: "MadeenahTaraweeh1445" },
  1444: { itemId: "MadeenahTaraweeh1444" },
  1443: { itemId: "MadeenahTaraweeh1443" },
  1442: { itemId: "MadeenahTaraweeh1442" },
  1441: { itemId: "MadeenahTaraweehTahajjud1441", fallbackItemId: "MadeenahTaraweeh1441" },
  1440: { itemId: "MadeenahTaraweeh1440" },
};

export function getArchiveCollection(ref: ArchiveRecitationRef): ArchiveCollection | null {
  const table = ref.mosque === "makkah" ? MAKKAH_ITEMS : MADINAH_ITEMS;
  const entry = table[ref.year];
  if (!entry) return null;
  return { mosque: ref.mosque, year: ref.year, ...entry };
}

export function archiveLabel(ref: ArchiveRecitationRef): string {
  const place = ref.mosque === "makkah" ? "Makkah" : "Madinah";
  return `${place} Taraweeh ${ref.year}`;
}

export function archiveDetailsUrl(itemId: string): string {
  return `https://archive.org/details/${encodeURIComponent(itemId)}`;
}

export function archiveDownloadUrl(itemId: string, fileName: string): string {
  const encodedPath = fileName
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
  return `https://archive.org/download/${encodeURIComponent(itemId)}/${encodedPath}`;
}

/** Pick the MP3 filename for `surahNumber` (1..114) from an archive.org item's file list. */
export function matchSurahAudioFile(files: string[], surahNumber: number): string | null {
  const pad3 = String(surahNumber).padStart(3, "0");
  const mp3s = files.filter((f) => /\.mp3$/i.test(f));

  // Prefer exact `001.mp3` (with optional folder prefix) first.
  const exact = mp3s.find((f) => {
    const base = f.split("/").pop() ?? f;
    return base.toLowerCase() === `${pad3}.mp3`;
  });
  if (exact) return exact;

  // Next prefer files starting with the 3-digit surah number (e.g. "067 - Al-Mulk.mp3" or "067_AlMulk.mp3").
  const prefixed = mp3s.find((f) => {
    const base = f.split("/").pop() ?? f;
    return new RegExp(`^${pad3}(?:\\D|$)`).test(base);
  });
  if (prefixed) return prefixed;

  return null;
}
