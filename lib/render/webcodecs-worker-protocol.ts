/**
 * Message protocol between the main-thread export host
 * (`exportVideoWebCodecsWorker` in `webcodecs-exporter.ts`) and the dedicated
 * encode worker (`webcodecs-worker.ts`).
 *
 * The worker owns the heavy render+encode loop (OffscreenCanvas + WebCodecs +
 * mp4-muxer) so it runs off the main thread and is immune to background-tab
 * timer throttling. The main thread keeps everything that depends on the DOM:
 * decoding the background video/image, decoding audio, and — crucially —
 * rendering the Arabic/translation text layers (the fonts are loaded via the
 * document's Google Fonts <link>, which a worker can't see). Text layers are
 * streamed to the worker on demand (`needText` → `text`); since the active ayah
 * index only ever advances, a single in-flight request is enough.
 *
 * All large payloads (ImageBitmaps, audio PCM buffers, the final MP4) cross the
 * boundary as transferables — zero-copy, no structured-clone duplication.
 */

import type { BackgroundSwitch } from "./backgrounds";
import type { ExportStage } from "./export-shared";
import type { TextState } from "./text-state";
import type { Timeline } from "./timing";

/** Decoded + span-sliced recitation audio, planar per channel. */
export interface WorkerAudioPayload {
  sampleRate: number;
  numChannels: number;
  /** One Float32Array per channel, already sliced to the export span. */
  channelData: Float32Array[];
  totalAudioFrames: number;
}

/**
 * Background handed to the worker. `static` is a fully-composited frame
 * (base + cover-fit image + overlay baked in) that the worker just blits;
 * `frames` is the sampled, downscaled loop cache of a video background that the
 * worker cover-fits + overlays itself, picking a frame per timestamp.
 */
export type WorkerBackground =
  | { kind: "static"; bitmap: ImageBitmap }
  | { kind: "frames"; frames: ImageBitmap[]; fps: number }
  /** A synced video: one frame per output frame, requested via `needFrame`. */
  | { kind: "stream" };

export interface WorkerInitMessage {
  type: "init";
  width: number;
  height: number;
  fps: number;
  frameDurUs: number;
  keyframeInterval: number;
  bitrate: number;
  videoCodec: string;
  overlayOpacity: number;
  backgroundSwitches: BackgroundSwitch[];
  timeline: Timeline;
  totalFrames: number;
  audio: WorkerAudioPayload | null;
  background: WorkerBackground;
}

/** Main → worker: a requested text-layer bitmap. */
export interface WorkerTextMessage {
  type: "text";
  bitmap: ImageBitmap;
}

/** Main → worker: the synced background frame for output frame `frame` (null = keep the last). */
export interface WorkerFrameMessage {
  type: "frame";
  frame: number;
  bitmap: ImageBitmap | null;
}

export type HostToWorker = WorkerInitMessage | WorkerTextMessage | WorkerFrameMessage;

export interface WorkerProgressMessage {
  type: "progress";
  stage: ExportStage;
  progress: number;
}

/** Worker → main: please render + transfer the text layer as it is now. */
export interface WorkerNeedTextMessage {
  type: "needText";
  state: TextState;
}

/** Worker → main: please decode + transfer the synced background for `frame`. */
export interface WorkerNeedFrameMessage {
  type: "needFrame";
  frame: number;
}

/** Worker → main: finished MP4 (the ArrayBuffer is transferred). */
export interface WorkerDoneMessage {
  type: "done";
  buffer: ArrayBuffer;
}

/**
 * Worker → main: failure. `unsupported: true` means the worker couldn't set up
 * WebCodecs/OffscreenCanvas at all (cheap, before any heavy work), so the host
 * can fall back to the in-thread path without having wasted a render.
 */
export interface WorkerErrorMessage {
  type: "error";
  message: string;
  unsupported?: boolean;
}

export type WorkerToHost =
  | WorkerProgressMessage
  | WorkerNeedTextMessage
  | WorkerNeedFrameMessage
  | WorkerDoneMessage
  | WorkerErrorMessage;

/** Instagram's reel spec names 128 kbps AAC. */
export const AUDIO_BITRATE = 128_000;
