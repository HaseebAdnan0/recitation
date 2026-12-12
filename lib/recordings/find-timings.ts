// Finds when each ayah starts in a library recording: SERVER ONLY. The audio is
// fetched here, never taken from the browser, so nobody can save wrong times for
// everyone else.

import { alignRecitation, transcriptionKeys } from "@/lib/align/align-recitation";
import { isAllowedProxyHost } from "@/lib/proxy-hosts";
import { cutMp3, type CutRecording } from "@/lib/recordings/mp3-pieces";
import { saveTimings, type FoundTimings } from "@/lib/recordings/saved-timings";
import { MAX_STUDIO_BYTES } from "@/lib/recordings/studio-limit";
import type { Recording } from "@/lib/recordings/types";
import type { VerseTiming } from "@/lib/types";

const PUBLISHED_CACHE_SECONDS = 60 * 60 * 24 * 30;
const DOWNLOAD_TIMEOUT_MS = 120_000;

export class RecordingTooLongError extends Error {}

interface PublishedTiming {
  /** 0 is whatever comes before the first ayah. */
  ayah: number;
  start_time: number;
  end_time: number;
}

/** When each ayah starts, as published by mp3quran.net. */
export async function publishedTimings({ surahs: [surah], timingsId }: Recording): Promise<VerseTiming[]> {
  const url = `https://www.mp3quran.net/api/v3/ayat_timing?surah=${surah}&read=${timingsId}`;
  const res = await fetch(url, { next: { revalidate: PUBLISHED_CACHE_SECONDS } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const published = (await res.json()) as PublishedTiming[];
  return published
    .filter(({ ayah, start_time, end_time }) => ayah > 0 && end_time > start_time)
    .map(({ ayah, start_time, end_time }) => ({
      verseKey: `${surah}:${ayah}`,
      number: ayah,
      startMs: start_time,
      endMs: end_time,
    }));
}

/** Download a recording, cut for transcription. */
export async function fetchRecording({ audioUrl }: Recording): Promise<CutRecording> {
  const res = await fetch(audioUrl, { cache: "no-store", signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!res.ok || !res.body || !isAllowedProxyHost(res.url)) {
    await res.body?.cancel();
    throw new Error(`The recording did not download (HTTP ${res.status})`);
  }
  if (Number(res.headers.get("content-length")) > MAX_STUDIO_BYTES) {
    await res.body.cancel();
    throw new RecordingTooLongError();
  }
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let bytes = 0;
  const reader = res.body.getReader();
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    bytes += read.value.byteLength;
    if (bytes > MAX_STUDIO_BYTES) {
      await reader.cancel();
      throw new RecordingTooLongError();
    }
    chunks.push(read.value);
  }
  return cutMp3(new Blob(chunks));
}

/** Transcribe a recording and keep what was found for whoever opens it next. */
export async function findTimings(recording: Recording, { pieces, durationMs }: CutRecording): Promise<FoundTimings> {
  const found = { durationMs, result: await alignRecitation(pieces, null, transcriptionKeys()) };
  await saveTimings(recording.id, found).catch((err) => console.error("Saving ayah times failed", err));
  return found;
}
