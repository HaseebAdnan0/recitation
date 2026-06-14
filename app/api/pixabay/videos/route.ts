import { NextRequest, NextResponse } from "next/server";
import type {
  BackgroundSearchResponse,
  BackgroundSearchResult,
} from "@/lib/types";

export const runtime = "nodejs";

const PER_PAGE = 15;
const PIXABAY_CACHE = "public, max-age=86400";

type Orientation = "landscape" | "portrait" | "square";

interface PixabayVideoTier {
  url: string;
  width: number;
  height: number;
  size?: number;
  thumbnail?: string;
}

interface PixabayVideoHit {
  id: number;
  duration: number;
  pageURL: string;
  user: string;
  user_id: number;
  videos: {
    large?: PixabayVideoTier;
    medium?: PixabayVideoTier;
    small?: PixabayVideoTier;
    tiny?: PixabayVideoTier;
  };
}

interface PixabayVideoSearch {
  hits?: PixabayVideoHit[];
}

/** Map our orientation to Pixabay's `orientation` param (videos use horizontal/vertical/all). */
function mapOrientation(o: Orientation): "horizontal" | "vertical" | "all" {
  if (o === "landscape") return "horizontal";
  if (o === "portrait") return "vertical";
  return "all";
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q") || "nature";
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const orientation = (sp.get("orientation") || "landscape") as Orientation;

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

  const url = new URL("https://pixabay.com/api/videos/");
  url.searchParams.set("key", key);
  url.searchParams.set("q", q);
  url.searchParams.set("orientation", mapOrientation(orientation));
  url.searchParams.set("per_page", String(PER_PAGE));
  url.searchParams.set("page", String(page));

  let data: PixabayVideoSearch;
  try {
    const res = await fetch(url.toString());
    if (!res.ok) throw new Error(`Pixabay HTTP ${res.status}`);
    data = (await res.json()) as PixabayVideoSearch;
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
  const results: BackgroundSearchResult[] = [];
  for (const h of hits) {
    const v = h.videos ?? {};
    const tier = v.large ?? v.medium ?? v.small ?? v.tiny;
    if (!tier?.url) continue;
    const thumb =
      v.large?.thumbnail ??
      v.medium?.thumbnail ??
      v.small?.thumbnail ??
      v.tiny?.thumbnail ??
      "";
    results.push({
      id: String(h.id),
      source: "pixabay",
      type: "video",
      previewImage: thumb,
      url: tier.url,
      width: tier.width,
      height: tier.height,
      durationSec: h.duration,
      author: h.user,
      authorUrl: h.user_id
        ? `https://pixabay.com/users/${h.user}-${h.user_id}/`
        : undefined,
      sourceUrl: h.pageURL,
    });
  }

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
