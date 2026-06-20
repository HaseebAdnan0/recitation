/**
 * Types shared by the export dispatcher (`exporter.ts`), the deterministic
 * WebCodecs encoder (`webcodecs-exporter.ts`), and the realtime MediaRecorder
 * fallback. Kept in their own module so the two encoders can import them
 * without creating an import cycle.
 */

import type { BackgroundAsset, StudioConfig } from "@/lib/types";
import type { Timeline } from "@/lib/render/timing";

export interface ExportInput {
  config: StudioConfig;
  audioUrl: string;
  background: BackgroundAsset | null;
  verses: { arabic: string; translation?: string }[];
  timeline: Timeline;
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
