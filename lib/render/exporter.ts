/**
 * Client-side video exporter.
 *
 * Pipeline: offscreen <canvas> compositor (drawScene per frame, driven by the
 * recitation audio's currentTime) → canvas.captureStream() video track +
 * WebAudio MediaStreamDestination audio track → MediaRecorder (WebM) → if the
 * recorded container is not MP4, ffmpeg.wasm transcodes WebM → MP4.
 *
 * Capture is real-time (MediaRecorder records the live stream), so an export
 * takes roughly as long as the recitation itself.
 */

import type { BackgroundAsset, StudioConfig } from "@/lib/types";
import { ASPECT_DIMENSIONS } from "@/lib/utils";
import { drawScene, ensureFontsReady } from "@/lib/render/draw";
import { activeIndexAt, type Timeline } from "@/lib/render/timing";
import {
  resolveBackgroundUrl,
  loadBackgroundImage,
  createBackgroundVideo,
  createAudioElement,
} from "@/lib/render/media";
import { transcodeToMp4 } from "@/lib/render/ffmpeg";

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
 * Pick the best supported mime type for MediaRecorder. MP4 (H.264/AAC) is
 * preferred so modern browsers (Chrome 130+, Safari) record MP4 directly and
 * skip the slow ffmpeg.wasm transcode entirely. WebM is the fallback (then
 * transcoded to MP4).
 */
function pickMimeType(): string {
  const candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=avc1,mp4a",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported) {
    for (const type of candidates) {
      if (MediaRecorder.isTypeSupported(type)) return type;
    }
  }
  return "video/webm";
}

/**
 * Run the full export and resolve with an MP4 Blob.
 */
export async function exportVideo(
  input: ExportInput,
  opts: ExportOptions,
): Promise<Blob> {
  const { config, audioUrl, background, verses, timeline } = input;
  const { onProgress, signal } = opts;

  if (signal?.aborted) throw new ExportAbortError();

  // ── Stage: preparing ──────────────────────────────────────────────────
  onProgress({ stage: "preparing", progress: 0 });

  await ensureFontsReady();
  onProgress({ stage: "preparing", progress: 0.2 });

  const { width, height } = ASPECT_DIMENSIONS[config.aspectRatio];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to acquire 2D canvas context");

  // Background drawable (image or video).
  let drawable: CanvasImageSource | null = null;
  let backgroundSize: { width: number; height: number } | null = null;
  let bgVideo: HTMLVideoElement | null = null;
  if (background) {
    const url = resolveBackgroundUrl(background);
    if (background.type === "video") {
      bgVideo = await createBackgroundVideo(url);
      drawable = bgVideo;
      backgroundSize = {
        width: bgVideo.videoWidth || background.width,
        height: bgVideo.videoHeight || background.height,
      };
    } else {
      const img = await loadBackgroundImage(url);
      drawable = img;
      backgroundSize = {
        width: img.naturalWidth || background.width,
        height: img.naturalHeight || background.height,
      };
    }
  }
  onProgress({ stage: "preparing", progress: 0.5 });

  // Audio element + WebAudio graph (audio captured into the stream only).
  const audio = createAudioElement(audioUrl);
  await waitForAudioReady(audio, signal);

  const startSec = timeline.audioStartMs / 1000;
  try {
    audio.currentTime = startSec;
  } catch {
    /* seeking may settle asynchronously below */
  }

  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) throw new Error("WebAudio is not supported in this browser");
  const audioCtx = new AudioCtor();
  const sourceNode = audioCtx.createMediaElementSource(audio);
  const destNode = audioCtx.createMediaStreamDestination();
  // Route audio ONLY to the recording stream (do not connect to speakers).
  sourceNode.connect(destNode);

  onProgress({ stage: "preparing", progress: 0.8 });

  // Combined stream: canvas video + captured audio.
  const fps = 30;
  const canvasStream = canvas.captureStream(fps);
  const mixedStream = new MediaStream();
  canvasStream.getVideoTracks().forEach((t) => mixedStream.addTrack(t));
  destNode.stream.getAudioTracks().forEach((t) => mixedStream.addTrack(t));

  const mimeType = pickMimeType();
  const recorder = new MediaRecorder(mixedStream, { mimeType });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  // Draw the first frame so the recording opens on real content.
  drawScene(ctx, width, height, {
    config,
    arabic: verses[0]?.arabic ?? "",
    translation: verses[0]?.translation,
    background: drawable,
    backgroundSize,
  });

  onProgress({ stage: "preparing", progress: 1 });

  // ── Stage: rendering ──────────────────────────────────────────────────
  const durationMs = Math.max(1, timeline.durationMs);
  const endMs = timeline.audioEndMs;

  let rafId = 0;
  let stopped = false;

  const recordedBlob = await new Promise<Blob>((resolve, reject) => {
    // Guards the single settlement of this promise: once we've resolved or
    // rejected, recorder.onstop must not resolve() a second time (a failure
    // path may reject() before/while the recorder is still stopping).
    let settled = false;

    const cleanupAbort = () => {
      signal?.removeEventListener("abort", onAbort);
    };

    const finish = () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      audio.pause();
      audio.removeEventListener("ended", onEnded);
      cleanupAbort();
      mixedStream.getTracks().forEach((t) => t.stop());
      bgVideo?.pause();
      void audioCtx.close().catch(() => {});
    };

    const onAbort = () => {
      if (stopped) return;
      finish();
      try {
        if (recorder.state !== "inactive") recorder.stop();
      } catch {
        /* ignore */
      }
      settled = true;
      reject(new ExportAbortError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    recorder.onstop = () => {
      // A failure path may already have rejected; never resolve after that.
      if (settled) return;
      settled = true;
      const blob = new Blob(chunks, { type: mimeType });
      resolve(blob);
    };
    recorder.onerror = () => {
      finish();
      settled = true;
      reject(new Error("MediaRecorder failed during capture"));
    };

    const stop = () => {
      if (stopped) return;
      finish();
      try {
        if (recorder.state !== "inactive") recorder.stop();
      } catch {
        /* onstop will still fire / has fired */
      }
    };

    // The recitation ending is the authoritative end-of-capture signal: rAF is
    // throttled (or paused) in a backgrounded tab, so `tick` may stop polling.
    // The "ended" event still fires and reliably drives the same stop() path.
    const onEnded = () => {
      onProgress({ stage: "rendering", progress: 1 });
      stop();
    };
    audio.addEventListener("ended", onEnded);

    const tick = () => {
      if (stopped) return;
      const audioMs = audio.currentTime * 1000;
      if (audioMs >= endMs || audio.ended) {
        // Draw the final verse one last time, then stop.
        const lastIdx = activeIndexAt(timeline, endMs);
        const last = verses[lastIdx];
        if (last) {
          drawScene(ctx, width, height, {
            config,
            arabic: last.arabic,
            translation: last.translation,
            background: drawable,
            backgroundSize,
          });
        }
        onProgress({ stage: "rendering", progress: 1 });
        stop();
        return;
      }

      const idx = activeIndexAt(timeline, audioMs);
      const verse = verses[idx];
      if (verse) {
        drawScene(ctx, width, height, {
          config,
          arabic: verse.arabic,
          translation: verse.translation,
          background: drawable,
          backgroundSize,
        });
      }

      const progress = Math.min(
        1,
        Math.max(0, (audioMs - timeline.audioStartMs) / durationMs),
      );
      onProgress({ stage: "rendering", progress });
      rafId = requestAnimationFrame(tick);
    };

    // Kick everything off together.
    const begin = () => {
      try {
        if (bgVideo) void bgVideo.play().catch(() => {});
        recorder.start();
        const playPromise = audio.play();
        if (playPromise) void playPromise.catch((err) => {
          finish();
          try {
            if (recorder.state !== "inactive") recorder.stop();
          } catch {
            /* ignore */
          }
          settled = true;
          reject(err instanceof Error ? err : new Error("Audio playback failed"));
          return;
        });
        if (audioCtx.state === "suspended") void audioCtx.resume().catch(() => {});
        rafId = requestAnimationFrame(tick);
      } catch (err) {
        finish();
        settled = true;
        reject(err instanceof Error ? err : new Error("Failed to start capture"));
      }
    };

    begin();
  });

  if (signal?.aborted) throw new ExportAbortError();

  // ── Stage: encoding ───────────────────────────────────────────────────
  if (recordedBlob.type.includes("mp4")) {
    onProgress({ stage: "encoding", progress: 1 });
    return recordedBlob;
  }

  onProgress({ stage: "encoding", progress: 0 });
  const mp4 = await transcodeToMp4(recordedBlob, (p) => {
    if (signal?.aborted) return;
    onProgress({ stage: "encoding", progress: p });
  });

  if (signal?.aborted) throw new ExportAbortError();
  onProgress({ stage: "encoding", progress: 1 });
  return mp4;
}

/** Resolve once the audio element can play through far enough to seek/play. */
function waitForAudioReady(audio: HTMLAudioElement, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ExportAbortError());
      return;
    }
    // readyState >= HAVE_CURRENT_DATA (2) means we can start.
    if (audio.readyState >= 2) {
      resolve();
      return;
    }
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Failed to load recitation audio"));
    };
    const onAbort = () => {
      cleanup();
      reject(new ExportAbortError());
    };
    const cleanup = () => {
      audio.removeEventListener("canplay", onReady);
      audio.removeEventListener("loadeddata", onReady);
      audio.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
    };
    audio.addEventListener("canplay", onReady, { once: true });
    audio.addEventListener("loadeddata", onReady, { once: true });
    audio.addEventListener("error", onError, { once: true });
    signal?.addEventListener("abort", onAbort, { once: true });
    audio.load();
  });
}
