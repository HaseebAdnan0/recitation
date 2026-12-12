// The newest prayers on haramain.info: SERVER ONLY.

import type { IsoDay } from "@/lib/recordings/haramain/dates";
import { parsePost, type FeedPost, type HaramainRecording } from "@/lib/recordings/haramain/parse";
import type { HaramPrayer } from "@/lib/recordings/haramain/prayer";
import type { RecordingKind } from "@/lib/recordings/types";

const FEED_URL = "http://www.haramain.info/feeds/posts/default?alt=json&max-results=50";
const FRESH_MS = 30 * 60_000;
const RETRY_MS = 2 * 60_000;
const TIMEOUT_MS = 10_000;
const RECITED_KINDS: RecordingKind[] = ["prayer", "taraweeh"];

interface Latest {
  prayers: HaramPrayer[];
  nextRefresh: number;
  refreshing: Promise<void> | null;
}

// The server's timer and the pages are built apart, and only share what is on globalThis.
const shared = globalThis as typeof globalThis & { latestHaramPrayers?: Latest };
const latest = (shared.latestHaramPrayers ??= { prayers: [], nextRefresh: 0, refreshing: null });

const isRecited = (parsed: HaramainRecording): parsed is HaramainRecording & { date: IsoDay } =>
  parsed.date !== null && RECITED_KINDS.includes(parsed.recording.kind);

async function readFeed(): Promise<HaramPrayer[]> {
  const res = await fetch(FEED_URL, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { feed } = (await res.json()) as { feed: { entry?: FeedPost[] } };
  return (feed.entry ?? [])
    .flatMap(parsePost)
    .filter(isRecited)
    .map(({ recording, date, passages }) => ({ recording, date, passages }));
}

async function refresh(): Promise<void> {
  try {
    const found = await readFeed();
    if (found.length > 0) latest.prayers = found;
    latest.nextRefresh = Date.now() + FRESH_MS;
  } catch (error) {
    console.warn("haramain.info feed:", error instanceof Error ? error.message : error);
    latest.nextRefresh = Date.now() + RETRY_MS;
  } finally {
    latest.refreshing = null;
  }
}

/** Newest first. The last known ones while the site is down, and none if it was never reached. */
export async function latestPrayers(): Promise<HaramPrayer[]> {
  if (Date.now() >= latest.nextRefresh) latest.refreshing ??= refresh();
  if (latest.prayers.length === 0) await latest.refreshing;
  return latest.prayers;
}
