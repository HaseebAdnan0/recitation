import { NextRequest, NextResponse } from "next/server";
import archiveOrg from "@/data/recordings/archive-org.json";
import yasserAlDosari from "@/data/recordings/yasser-al-dosari.json";
import { queryRecordings } from "@/lib/recordings/query";
import { RECORDING_TABS, type Recording } from "@/lib/recordings/types";

const CATALOG = [yasserAlDosari, archiveOrg].flat() as unknown as Recording[];

/** GET /api/recordings: one page of the recordings library, filtered. */
export function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const tab = RECORDING_TABS.find((t) => t.value === params.get("tab"));
  if (!tab) return NextResponse.json({ error: "Unknown tab." }, { status: 400 });

  const text = (name: string) => params.get(name) || undefined;
  return NextResponse.json(
    queryRecordings(CATALOG, {
      tab: tab.value,
      reciter: text("reciter"),
      kind: text("kind"),
      surah: Number(params.get("surah")) || undefined,
      year: Number(params.get("year")) || undefined,
      prayer: text("prayer"),
      feel: text("feel"),
      set: text("set"),
      search: text("search"),
      page: Math.max(1, Math.floor(Number(params.get("page"))) || 1),
    }),
  );
}
