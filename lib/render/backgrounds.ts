import type { BackgroundClip, BackgroundAsset } from "@/lib/types";

/** A stretch of the video with one background. */
export interface BackgroundRun {
  background: BackgroundAsset | null;
  startMs: number;
  endMs: number;
}

/** Where a clip plays. It plays again each time the clips loop. */
export interface PlacedBackground extends BackgroundRun {
  background: BackgroundAsset;
  clipId: string;
  isRepeat: boolean;
}

export const MIN_CLIP_MS = 500;
const PHOTO_MS = 5000;
/** For videos whose length is not known. */
const UNKNOWN_VIDEO_MS = 10_000;

function clipLengthMs({ background, durationMs }: BackgroundClip, videoMs: number): number {
  if (durationMs !== undefined) return Math.max(MIN_CLIP_MS, durationMs);
  if (background.syncOffsetSec !== undefined) return videoMs;
  if (background.type === "photo") return PHOTO_MS;
  return background.durationSec ? Math.max(MIN_CLIP_MS, background.durationSec * 1000) : UNKNOWN_VIDEO_MS;
}

/** Play clips one after another for the whole video, looping them or holding the last one until it ends. */
export function placeBackgrounds(clips: BackgroundClip[], videoMs: number, isLooped: boolean): PlacedBackground[] {
  if (clips.length === 0 || videoMs <= 0) return [];
  const isWhole = clips.length === 1 && clips[0].durationMs === undefined;
  const placed: PlacedBackground[] = [];
  let startMs = 0;
  for (let i = 0; startMs < videoMs && (isLooped || i < clips.length); i++) {
    const clip = clips[i % clips.length];
    const endMs = Math.min(videoMs, startMs + (isWhole ? videoMs : clipLengthMs(clip, videoMs)));
    placed.push({ clipId: clip.id, background: clip.background, startMs, endMs, isRepeat: i >= clips.length });
    startMs = endMs;
  }
  placed[placed.length - 1].endMs = videoMs;
  return placed;
}

export function runAt<Run extends BackgroundRun>(runs: Run[], sceneMs: number): Run | null {
  return runs.findLast(({ startMs }) => startMs <= sceneMs) ?? runs[0] ?? null;
}

export function isSameBackground(a: BackgroundAsset, b: BackgroundAsset): boolean {
  return a.source === b.source && a.type === b.type && a.id === b.id;
}

/** Where a clip dropped at `sceneMs` goes among the others. */
export function dropIndex(placed: PlacedBackground[], sceneMs: number, draggedId?: string): number {
  return placed.filter(
    ({ clipId, isRepeat, startMs, endMs }) => !isRepeat && clipId !== draggedId && (startMs + endMs) / 2 < sceneMs,
  ).length;
}
