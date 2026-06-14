import { NextRequest, NextResponse } from "next/server";
import type {
  BackgroundSearchResponse,
  BackgroundSearchResult,
} from "@/lib/types";

export const runtime = "nodejs";

const PER_PAGE = 15;
const PIXABAY_CACHE = "public, max-age=86400";

interface PixabayPhotoHit {
  id: number;
  pageURL: string;
  webformatURL: string;
  largeImageURL: string;
  imageWidth: number;
  imageHeight: number;
  user: string;
  user_id: number;
}

interface PixabayPhotoSearch {
  hits?: PixabayPhotoHit[];
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q") || "nature";
  const page = Math.max(1, Number(sp.get("page")) || 1);

  const key = process.env.PIXABAY_API_KEY;
  if (!key) {
    const body: BackgroundSearchResponse = {
      results: [],
      page,
      hasMore: false,
      disabled: true,
    };
    // Don't cache the disabled response — it must clear the moment a key is set.
    return NextResponse.json(body, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const url = new URL("https://pixabay.com/api/");
  url.searchParams.set("key", key);
  url.searchParams.set("q", q);
  url.searchParams.set("per_page", String(PER_PAGE));
  url.searchParams.set("page", String(page));
  url.searchParams.set("image_type", "photo");

  let data: PixabayPhotoSearch;
  try {
    const res = await fetch(url.toString());
    if (!res.ok) throw new Error(`Pixabay HTTP ${res.status}`);
    data = (await res.json()) as PixabayPhotoSearch;
  } catch {
    const body: BackgroundSearchResponse = {
      results: [],
      page,
      hasMore: false,
    };
    // Never cache an upstream failure.
    return NextResponse.json(body, {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const hits = data.hits ?? [];
  const results: BackgroundSearchResult[] = hits.map((h) => ({
    id: String(h.id),
    source: "pixabay",
    type: "photo",
    previewImage: h.webformatURL,
    url: h.largeImageURL,
    width: h.imageWidth,
    height: h.imageHeight,
    author: h.user,
    authorUrl: h.user_id
      ? `https://pixabay.com/users/${h.user}-${h.user_id}/`
      : undefined,
    sourceUrl: h.pageURL,
  }));

  const body: BackgroundSearchResponse = {
    results,
    page,
    hasMore: hits.length === PER_PAGE,
  };
  return NextResponse.json(body, {
    status: 200,
    headers: { "Cache-Control": PIXABAY_CACHE },
  });
}
