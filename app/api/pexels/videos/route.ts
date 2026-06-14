import { NextRequest, NextResponse } from "next/server";
import type {
  BackgroundSearchResponse,
  BackgroundSearchResult,
} from "@/lib/types";

export const runtime = "nodejs";

const PER_PAGE = 15;

type Orientation = "landscape" | "portrait" | "square";

interface PexelsVideoFile {
  id: number;
  quality: string;
  file_type: string;
  width: number | null;
  height: number | null;
  link: string;
}

interface PexelsVideoUser {
  id: number;
  name: string;
  url: string;
}

interface PexelsVideo {
  id: number;
  width: number;
  height: number;
  duration: number;
  /** Pexels web page for this video. */
  url: string;
  image: string;
  user: PexelsVideoUser;
  video_files: PexelsVideoFile[];
}

interface PexelsVideoSearch {
  videos?: PexelsVideo[];
}

/**
 * Choose the best mp4 file: only `video/mp4`, prefer the highest width that is
 * still <= 1920 (avoids huge 4K files); if none qualify, fall back to the first
 * mp4 (or first file).
 */
function pickMp4(files: PexelsVideoFile[]): PexelsVideoFile | undefined {
  const mp4s = files.filter((f) => f.file_type === "video/mp4");
  const pool = mp4s.length > 0 ? mp4s : files;
  if (pool.length === 0) return undefined;

  const within = pool
    .filter((f) => (f.width ?? 0) <= 1920 && (f.width ?? 0) > 0)
    .sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
  if (within.length > 0) return within[0];

  // No file at/under 1920 width: pick the smallest available instead of a 4K.
  const sorted = [...pool].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  return sorted[0] ?? pool[0];
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q") || "nature";
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const orientation = (sp.get("orientation") || "landscape") as Orientation;

  const key = process.env.PEXELS_API_KEY;
  if (!key) {
    const body: BackgroundSearchResponse = {
      results: [],
      page,
      hasMore: false,
      disabled: true,
    };
    return NextResponse.json(body, { status: 200 });
  }

  const url = new URL("https://api.pexels.com/v1/videos/search");
  url.searchParams.set("query", q);
  url.searchParams.set("orientation", orientation);
  url.searchParams.set("per_page", String(PER_PAGE));
  url.searchParams.set("page", String(page));

  let data: PexelsVideoSearch;
  try {
    const res = await fetch(url.toString(), {
      headers: { Authorization: key },
    });
    if (!res.ok) throw new Error(`Pexels HTTP ${res.status}`);
    data = (await res.json()) as PexelsVideoSearch;
  } catch {
    const body: BackgroundSearchResponse = {
      results: [],
      page,
      hasMore: false,
    };
    return NextResponse.json(body, { status: 502 });
  }

  const videos = data.videos ?? [];
  const results: BackgroundSearchResult[] = [];
  for (const v of videos) {
    const file = pickMp4(v.video_files ?? []);
    if (!file) continue;
    results.push({
      id: String(v.id),
      source: "pexels",
      type: "video",
      previewImage: v.image,
      url: file.link,
      width: file.width ?? v.width,
      height: file.height ?? v.height,
      durationSec: v.duration,
      author: v.user?.name,
      authorUrl: v.user?.url,
      sourceUrl: v.url,
    });
  }

  const body: BackgroundSearchResponse = {
    results,
    page,
    hasMore: videos.length === PER_PAGE,
  };
  return NextResponse.json(body, { status: 200 });
}
