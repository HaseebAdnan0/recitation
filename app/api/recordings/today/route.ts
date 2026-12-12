import { NextResponse } from "next/server";
import { latestPrayers } from "@/lib/recordings/haramain/today";

export const dynamic = "force-dynamic";

const STRIP_SIZE = 4;

/** GET /api/recordings/today: the last few prayers from Makkah and Madinah. */
export async function GET() {
  const prayers = (await latestPrayers()).slice(0, STRIP_SIZE);
  return NextResponse.json({ prayers });
}
