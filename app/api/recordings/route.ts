import { NextRequest, NextResponse } from "next/server";
import archiveOrg from "@/data/recordings/archive-org.json";
import yasserAlDosari from "@/data/recordings/yasser-al-dosari.json";
import { queryRecordings } from "@/lib/recordings/query";
import { RECORDING_FILTERS, type Recording, type RecordingFilters } from "@/lib/recordings/types";

const CATALOG = [yasserAlDosari, archiveOrg].flat() as unknown as Recording[];

/** GET /api/recordings: one page of the recordings library, filtered. */
export function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const filters: RecordingFilters = {};
  for (const name of RECORDING_FILTERS) filters[name] = params.get(name) || undefined;

  return NextResponse.json(
    queryRecordings(CATALOG, {
      filters,
      search: params.get("search") || undefined,
      page: Math.max(1, Math.floor(Number(params.get("page"))) || 1),
    }),
  );
}
