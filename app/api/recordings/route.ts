import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/server";
import { isDbConfigured } from "@/lib/db/client";
import { CATALOG } from "@/lib/recordings/catalog";
import { likesByRecording } from "@/lib/recordings/likes";
import { queryRecordings } from "@/lib/recordings/query";
import {
  RECORDING_FILTERS,
  type RecordingFilters,
  type RecordingLike,
  type RecordingListResponse,
} from "@/lib/recordings/types";

/** The library works without likes, so a database problem only turns them off. */
async function loadLikes(): Promise<Map<string, RecordingLike> | null> {
  if (!isDbConfigured()) return null;
  try {
    const user = await getSessionUser();
    return await likesByRecording(user?.id ?? null);
  } catch (err) {
    console.error("Loading recording likes failed", err);
    return null;
  }
}

/** GET /api/recordings: one page of the recordings library, filtered. */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const filters: RecordingFilters = {};
  for (const name of RECORDING_FILTERS) filters[name] = params.get(name) || undefined;

  const likes = await loadLikes();
  const list = queryRecordings(CATALOG, {
    filters,
    search: params.get("search") || undefined,
    sort: params.get("sort") === "popular" ? "popular" : "newest",
    page: Math.max(1, Math.floor(Number(params.get("page"))) || 1),
    likes: likes ?? undefined,
  });
  const response: RecordingListResponse = {
    ...list,
    likes: likes && Object.fromEntries(list.results.flatMap(({ id }) => {
      const like = likes.get(id);
      return like ? [[id, like]] : [];
    })),
  };
  return NextResponse.json(response, { headers: { "Cache-Control": "private, no-store" } });
}
