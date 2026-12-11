import { NextResponse } from "next/server";
import { loadLikes } from "@/lib/recordings/likes";
import { listReciters } from "@/lib/recordings/reciters";

export const dynamic = "force-dynamic";

/** GET /api/recordings/reciters: every reciter in the library, most popular first. */
export async function GET() {
  return NextResponse.json(
    { reciters: listReciters(await loadLikes()) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
