import { NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db/client";
import { distinctReciters } from "@/lib/community/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — distinct reciter labels in the public feed (for the filter). */
export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ reciters: [] });
  }
  const reciters = await distinctReciters();
  return NextResponse.json({ reciters });
}
