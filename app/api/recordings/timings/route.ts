import { NextRequest, NextResponse } from "next/server";
import { findRecording } from "@/lib/recordings/catalog";
import type { VerseTiming } from "@/lib/types";

const CACHE_SECONDS = 60 * 60 * 24 * 30;

interface PublishedTiming {
  /** 0 is whatever comes before the first ayah. */
  ayah: number;
  start_time: number;
  end_time: number;
}

/** GET /api/recordings/timings?id=: when each ayah starts, as published by mp3quran.net. */
export async function GET(req: NextRequest) {
  const recording = findRecording(req.nextUrl.searchParams.get("id"));
  if (!recording?.timingsId) return NextResponse.json({ error: "No ayah times for this recording." }, { status: 404 });

  const [surah] = recording.surahs;
  const url = `https://www.mp3quran.net/api/v3/ayat_timing?surah=${surah}&read=${recording.timingsId}`;
  try {
    const res = await fetch(url, { next: { revalidate: CACHE_SECONDS } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const published = (await res.json()) as PublishedTiming[];
    const timings: VerseTiming[] = published
      .filter(({ ayah, start_time, end_time }) => ayah > 0 && end_time > start_time)
      .map(({ ayah, start_time, end_time }) => ({
        verseKey: `${surah}:${ayah}`,
        number: ayah,
        startMs: start_time,
        endMs: end_time,
      }));
    return NextResponse.json({ timings });
  } catch (err) {
    console.error("Loading ayah times failed", err);
    return NextResponse.json({ error: "The ayah times did not load. Try again." }, { status: 502 });
  }
}
