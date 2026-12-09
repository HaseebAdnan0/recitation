import { NextRequest, NextResponse } from "next/server";
import type { ArchiveMosque, VerseTiming } from "@/lib/types";
import {
  archiveDetailsUrl,
  archiveDownloadUrl,
  archiveLabel,
  getArchiveCollection,
  matchSurahAudioFile,
} from "@/lib/quran/archive";
import { dbExecute, dbQuery, isDbConfigured } from "@/lib/db/client";

export const runtime = "nodejs";

/** In-memory cache of archive.org item file lists (per server process). */
const itemFilesCache = new Map<string, string[]>();
/** In-memory cache of computed ayah timings keyed by `mosque:year:surah`. */
const timingsMemCache = new Map<string, VerseTiming[]>();

function cacheKey(mosque: ArchiveMosque, year: number, surah: number): string {
  return `${mosque}:${year}:${surah}`;
}

async function fetchItemFiles(itemId: string): Promise<string[]> {
  const cached = itemFilesCache.get(itemId);
  if (cached) return cached;
  const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(itemId)}/files`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { result?: Array<{ name?: string }> };
  const names = (data.result ?? [])
    .map((f) => f.name)
    .filter((n): n is string => typeof n === "string");
  if (names.length > 0) itemFilesCache.set(itemId, names);
  return names;
}

async function readCachedTimings(
  mosque: ArchiveMosque,
  year: number,
  surah: number,
): Promise<VerseTiming[] | null> {
  const key = cacheKey(mosque, year, surah);
  if (timingsMemCache.has(key)) return timingsMemCache.get(key)!;
  if (!isDbConfigured()) return null;
  try {
    const rows = await dbQuery<{ timings_json: string | VerseTiming[] }>(
      "SELECT timings_json FROM archive_timings WHERE mosque = ? AND hijri_year = ? AND surah_number = ? LIMIT 1",
      [mosque, year, surah],
    );
    if (rows.length === 0) return null;
    const raw = rows[0].timings_json;
    const parsed = typeof raw === "string" ? (JSON.parse(raw) as VerseTiming[]) : raw;
    if (Array.isArray(parsed) && parsed.length > 0) {
      timingsMemCache.set(key, parsed);
      return parsed;
    }
  } catch {
    // Table may not be migrated yet; degrade cleanly to uncached.
  }
  return null;
}

function parseMosque(value: string | null): ArchiveMosque | null {
  return value === "makkah" || value === "madinah" ? value : null;
}

export async function GET(req: NextRequest) {
  const mosque = parseMosque(req.nextUrl.searchParams.get("mosque"));
  const year = Number(req.nextUrl.searchParams.get("year"));
  const surah = Number(req.nextUrl.searchParams.get("surah"));

  if (!mosque || !Number.isInteger(year) || !Number.isInteger(surah) || surah < 1 || surah > 114) {
    return NextResponse.json({ error: "Invalid mosque, year, or surah." }, { status: 400 });
  }

  const collection = getArchiveCollection({ mosque, year });
  if (!collection) {
    return NextResponse.json({ error: "That year is not available yet." }, { status: 404 });
  }

  // Try primary item, then fallback item if defined.
  const candidates = [collection.itemId, collection.fallbackItemId].filter(
    (id): id is string => Boolean(id),
  );
  let resolvedItem = collection.itemId;
  let matchedFile: string | null = null;

  for (const itemId of candidates) {
    try {
      const files = await fetchItemFiles(itemId);
      const hit = matchSurahAudioFile(files, surah);
      if (hit) {
        resolvedItem = itemId;
        matchedFile = hit;
        break;
      }
    } catch {
      /* try next candidate */
    }
  }

  // Fallback to standard 3-digit naming (`001.mp3`..`114.mp3`) if metadata API was slow.
  const fileName = matchedFile ?? `${String(surah).padStart(3, "0")}.mp3`;
  const timings = await readCachedTimings(mosque, year, surah);

  return NextResponse.json({
    itemId: resolvedItem,
    audioUrl: archiveDownloadUrl(resolvedItem, fileName),
    creditUrl: archiveDetailsUrl(resolvedItem),
    creditLabel: `${archiveLabel({ mosque, year })} (Internet Archive)`,
    timings,
  });
}

export async function POST(req: NextRequest) {
  let body: {
    mosque?: string;
    year?: number;
    surah?: number;
    itemId?: string;
    timings?: VerseTiming[];
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const mosque = parseMosque(body.mosque ?? null);
  const year = Number(body.year);
  const surah = Number(body.surah);
  const itemId = typeof body.itemId === "string" ? body.itemId.slice(0, 120) : "";
  const timings = Array.isArray(body.timings) ? body.timings : [];

  if (
    !mosque ||
    !Number.isInteger(year) ||
    !Number.isInteger(surah) ||
    surah < 1 ||
    surah > 114 ||
    timings.length === 0 ||
    !getArchiveCollection({ mosque, year })
  ) {
    return NextResponse.json({ error: "Invalid archive timing payload." }, { status: 400 });
  }

  timingsMemCache.set(cacheKey(mosque, year, surah), timings);

  if (isDbConfigured()) {
    try {
      await dbExecute(
        `INSERT INTO archive_timings (mosque, hijri_year, surah_number, item_id, timings_json)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE item_id = VALUES(item_id), timings_json = VALUES(timings_json)`,
        [mosque, year, surah, itemId, JSON.stringify(timings)],
      );
    } catch {
      // Ignore if archive_timings table hasn't been migrated yet; memory cache still holds it.
    }
  }

  return NextResponse.json({ saved: true });
}
