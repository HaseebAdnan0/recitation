import { registerLocalMedia } from "@/lib/render/media";
import { recordingUrl, type SpokenVoice } from "@/lib/spoken/voices";

/** One ayah's translation, read aloud. */
export interface SpokenClip {
  sourceId: string;
  url: string;
  durationMs: number;
}

/** By verse key. */
export type SpokenClips = ReadonlyMap<string, SpokenClip>;

const NOT_FOUND = 404;
const PARALLEL_DOWNLOADS = 6;

/** Kept while the page is open, as videos being made may still use them. */
const loadedClips = new Map<string, SpokenClip>();

/** Null for the rare ayah with no recording. */
async function loadClip(voice: SpokenVoice, verseKey: string): Promise<SpokenClip | null> {
  const remoteUrl = recordingUrl(voice, verseKey);
  const loaded = loadedClips.get(remoteUrl);
  if (loaded) return loaded;
  const res = await fetch(remoteUrl);
  if (res.status === NOT_FOUND) return null;
  if (!res.ok) throw new Error(`No recording of ${verseKey} (${res.status})`);
  const audio = await res.blob();
  const { Input, ALL_FORMATS, BlobSource } = await import("mediabunny");
  const media = new Input({ formats: ALL_FORMATS, source: new BlobSource(audio) });
  const durationMs = Math.round((await media.computeDuration().finally(() => media.dispose())) * 1000);
  const url = URL.createObjectURL(audio);
  registerLocalMedia(url, audio);
  const clip = { sourceId: `spoken:${voice.id}:${verseKey}`, url, durationMs };
  loadedClips.set(remoteUrl, clip);
  return clip;
}

export async function loadSpokenClips(voice: SpokenVoice, verseKeys: string[]): Promise<SpokenClips> {
  const clips = new Map<string, SpokenClip>();
  const waiting = [...new Set(verseKeys)];
  const download = async () => {
    for (let key = waiting.shift(); key; key = waiting.shift()) {
      const clip = await loadClip(voice, key);
      if (clip) clips.set(key, clip);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, download));
  return clips;
}

export function spokenUrls(clips: SpokenClips | null | undefined): Record<string, string> {
  return Object.fromEntries([...(clips?.values() ?? [])].map(({ sourceId, url }) => [sourceId, url]));
}
