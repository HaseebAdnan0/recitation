/**
 * Types shared by the export dispatcher (`exporter.ts`), the deterministic
 * WebCodecs encoder (`webcodecs-exporter.ts`), and the realtime MediaRecorder
 * fallback. Kept in their own module so the two encoders can import them
 * without creating an import cycle.
 */

import type { BackgroundAsset, StudioConfig } from "@/lib/types";
import type { BackgroundRun } from "@/lib/render/backgrounds";
import type { TextContent } from "@/lib/render/draw";
import type { Timeline } from "@/lib/render/timing";
import type { CompiledTimeline } from "@/lib/render/audio-fades";

export interface ExportInput {
  config: StudioConfig;
  audioUrl: string;
  /** Map of sourceId -> playable URL when exporting multi-source/compiled timelines. */
  audioUrls?: Record<string, string>;
  background: BackgroundAsset | null;
  /** In place of `background`, when the video has several. */
  backgroundRuns?: BackgroundRun[];
  verses: TextContent[];
  timeline: Timeline;
  /** Multi-slice compiled timeline with audio fades (when present, drives audio & sync). */
  compiledTimeline?: CompiledTimeline;
  fileName?: string;
}

export type ExportStage = "preparing" | "rendering" | "encoding";

export interface ExportProgress {
  stage: ExportStage;
  /** 0..1 within the current stage. */
  progress: number;
}

export interface ExportOptions {
  onProgress: (p: ExportProgress) => void;
  signal?: AbortSignal;
}

export const CANVAS_UNAVAILABLE_MESSAGE =
  "The browser refused a drawing canvas for the export. Reload the page and export again.";

/** Error thrown when an export is aborted via AbortSignal. */
export class ExportAbortError extends Error {
  constructor() {
    super("Export cancelled");
    this.name = "ExportAbortError";
  }
}

/**
 * Thrown by the WebCodecs encoder during its (cheap) setup phase when the
 * browser can't encode H.264/AAC via WebCodecs. The dispatcher catches this
 * specific error and falls back to the realtime MediaRecorder pipeline. It is
 * only ever thrown before any expensive rendering work begins, so the fallback
 * never duplicates a long render.
 */
export class WebCodecsUnsupportedError extends Error {
  constructor(message = "WebCodecs MP4 export is not supported in this browser") {
    super(message);
    this.name = "WebCodecsUnsupportedError";
  }
}

/** Fit (w,h) within a max longest-edge, preserving aspect ratio (never upscales). */
export function fitWithin(
  w: number,
  h: number,
  maxEdge: number,
): { width: number; height: number } {
  const longest = Math.max(w, h);
  if (longest <= maxEdge || longest === 0) {
    return { width: Math.round(w), height: Math.round(h) };
  }
  const k = maxEdge / longest;
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}
