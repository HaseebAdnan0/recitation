import { NextRequest, NextResponse } from "next/server";
import type {
  BackgroundSearchResponse,
  BackgroundSearchResult,
} from "@/lib/types";

export const runtime = "nodejs";

const PER_PAGE = 15;

type Orientation = "landscape" | "portrait" | "square";

interface PexelsPhotoSrc {
  original: string;
  large2x: string;
  large: string;
  medium: string;
  small: string;
  portrait: string;
  landscape: string;
  tiny: string;
}

interface PexelsPhoto {
  id: number;
  width: number;
  height: number;
  url: string;
  photographer: string;
  photographer_url: string;
  src: PexelsPhotoSrc;
}

interface PexelsPhotoSearch {
  photos?: PexelsPhoto[];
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

  const url = new URL("https://api.pexels.com/v1/search");
  url.searchParams.set("query", q);
  url.searchParams.set("orientation", orientation);
  url.searchParams.set("per_page", String(PER_PAGE));
  url.searchParams.set("page", String(page));

  let data: PexelsPhotoSearch;
  try {
    const res = await fetch(url.toString(), {
      headers: { Authorization: key },
    });
    if (!res.ok) throw new Error(`Pexels HTTP ${res.status}`);
    data = (await res.json()) as PexelsPhotoSearch;
  } catch {
    const body: BackgroundSearchResponse = {
      results: [],
      page,
      hasMore: false,
    };
    return NextResponse.json(body, { status: 502 });
  }

  const photos = data.photos ?? [];
  const results: BackgroundSearchResult[] = photos.map((p) => ({
    id: String(p.id),
    source: "pexels",
    type: "photo",
    previewImage: p.src?.large ?? p.src?.medium ?? p.src?.original,
    url: p.src?.original ?? p.src?.large,
    width: p.width,
    height: p.height,
    author: p.photographer,
    authorUrl: p.photographer_url,
    sourceUrl: p.url,
  }));

  const body: BackgroundSearchResponse = {
    results,
    page,
    hasMore: photos.length === PER_PAGE,
  };
  return NextResponse.json(body, { status: 200 });
}
