import { NextRequest, NextResponse } from "next/server";
import { CATALOG } from "@/lib/recordings/catalog";
import { loadLikes } from "@/lib/recordings/likes";
import { queryRecordings } from "@/lib/recordings/query";
import { byPopularity } from "@/lib/recordings/reciters";
import {
  RECORDING_FILTERS,
  type RecordingFilters,
  type RecordingListResponse,
} from "@/lib/recordings/types";

/** GET /api/recordings: one page of the recordings library, filtered. */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const filters: RecordingFilters = {};
  for (const name of RECORDING_FILTERS) filters[name] = params.get(name) || undefined;

  const likes = await loadLikes();
  const list = queryRecordings(CATALOG, {
    id: params.get("recording") || undefined,
    filters,
    search: params.get("search") || undefined,
    sort: params.get("sort") === "popular" ? "popular" : "newest",
    page: Math.max(1, Math.floor(Number(params.get("page"))) || 1),
    likes: likes ?? undefined,
  });
  const popularFirst = byPopularity(likes ?? new Map());
  list.options.reciter.sort((a, b) => popularFirst(a.value, b.value));

  const response: RecordingListResponse = {
    ...list,
    likes: likes && Object.fromEntries(list.results.flatMap(({ id }) => {
      const like = likes.get(id);
      return like ? [[id, like]] : [];
    })),
  };
  return NextResponse.json(response, { headers: { "Cache-Control": "private, no-store" } });
}
