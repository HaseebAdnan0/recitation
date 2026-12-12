// How data/recordings/haramain.json is stored: one short row per recording, with
// everything that can be worked out from the rest left out.

import type { Recording, RecordingKind, RecordingPrayer } from "../types.ts";

const ID_PREFIX = "haramain/";
const SITE_URL = "https://www.haramain.info/";
const AUDIO_HOSTS = {
  a: "https://archive.org/download/",
  q: "https://mirrors.quranicaudio.com/haramain/",
} as const;

type Verses = NonNullable<Recording["verses"]>;

type Row = [
  /** The id without its prefix: the post's address, then the place in the post when it has several. */
  path: string,
  /** The host's letter, then the rest of the address. */
  audio: string,
  reciter: number,
  service: number,
  /** Surah, first and last ayah; or the surahs alone. */
  verses: Verses | 0,
  surahs: number[] | 0,
  year: number | null,
  month: number | null,
  day: number | null,
  night?: number,
];

export interface CompactRecordings {
  reciters: string[];
  services: Array<{ title: string; kind: string; prayer: string | null }>;
  rows: unknown[][];
}

const PART_OF_POST = /^(\d{4}\/\d\d\/[^/]+)\/\d+$/;

function pageUrl(path: string): string {
  return `${SITE_URL}${path.replace(PART_OF_POST, "$1")}.html`;
}

function shortAudio(url: string): string {
  const host = Object.entries(AUDIO_HOSTS).find(([, prefix]) => url.startsWith(prefix));
  return host ? host[0] + url.slice(host[1].length) : url;
}

function fullAudio(short: string): string {
  return short.startsWith("https:") ? short : AUDIO_HOSTS[short[0] as keyof typeof AUDIO_HOSTS] + short.slice(1);
}

function indexIn(list: string[], value: string): number {
  const known = list.indexOf(value);
  return known >= 0 ? known : list.push(value) - 1;
}

export function compact(recordings: Recording[]): CompactRecordings {
  const reciters: string[] = [];
  const services: string[] = [];
  const rows = recordings.map((recording): Row => {
    const { id, audioUrl, reciter, title, kind, prayer, verses, surahs, year, month, day, night } = recording;
    const row: Row = [
      id.slice(ID_PREFIX.length),
      shortAudio(audioUrl),
      indexIn(reciters, reciter),
      indexIn(services, JSON.stringify({ title, kind, prayer })),
      verses ?? 0,
      verses || surahs.length === 0 ? 0 : surahs,
      year,
      month,
      day,
    ];
    if (night) row.push(night);
    return row;
  });
  return { reciters, services: services.map((service) => JSON.parse(service)), rows };
}

export function expand({ reciters, services, rows }: CompactRecordings): Recording[] {
  return (rows as Row[]).map(([path, audio, reciter, service, verses, surahs, year, month, day, night]) => ({
    id: ID_PREFIX + path,
    reciter: reciters[reciter],
    kind: services[service].kind as RecordingKind,
    title: services[service].title,
    surahs: verses ? [verses[0]] : surahs || [],
    verses: verses || null,
    year,
    month,
    day,
    night: night ?? null,
    prayer: services[service].prayer as RecordingPrayer | null,
    set: null,
    audioUrl: fullAudio(audio),
    bytes: null,
    pageUrl: pageUrl(path),
  }));
}
