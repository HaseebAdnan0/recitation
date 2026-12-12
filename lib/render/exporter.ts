/**
 * Client-side video exporter.
 *
 * Primary path is a deterministic, non-realtime WebCodecs render+encode (see
 * `webcodecs-exporter.ts`): every frame is drawn and encoded with an exact
 * timestamp and muxed straight to MP4, giving an exact duration and a
 * per-frame-seeked background that can't stall. The dispatcher below uses it
 * whenever the browser supports it.
 *
 * Fallback path (this file, `exportVideoRealtime`): offscreen <canvas>
 * compositor driven by the audio's currentTime → canvas.captureStream() +
 * WebAudio MediaStreamDestination → MediaRecorder (WebM) → ffmpeg.wasm
 * normalizes the recording into a constant-frame-rate MP4. Used only where
 * WebCodecs/H.264/AAC isn't available (e.g. older Firefox).
 *
 * The fallback deliberately records WebM (not MP4): MediaRecorder's MP4 is
 * fragmented MP4 with no top-level duration, which makes external players
 * mis-time it (a 46s clip plays as a laggy ~8s). WebM carries per-frame
 * timestamps that ffmpeg uses to build an MP4 with the right duration. The
 * fallback's capture is real-time, so it takes roughly as long as the
 * recitation plus the ffmpeg encode.
 */

import { resolveExportDimensions } from "@/lib/utils";
import { drawScene, ensureFontsReady } from "@/lib/render/draw";
import { loadLogo } from "@/lib/render/brand-logo";
import { exportableConfig } from "@/lib/render/export-4k";
import { videoDurationMs } from "@/lib/render/timing";
import { textStateAt } from "@/lib/render/text-state";
import {
  resolveBackgroundUrl,
  loadBackgroundImage,
  createBackgroundVideo,
  createAudioElement,
  syncedVideoTime,
} from "@/lib/render/media";
import { transcodeToMp4 } from "@/lib/render/ffmpeg";
import {
  exportVideoWebCodecs,
  exportVideoWebCodecsWorker,
  isWebCodecsExportSupported,
  isWorkerWebCodecsSupported,
  prepareExportPcm,
} from "@/lib/render/webcodecs-exporter";
import { recitationPositionAtSceneMs } from "@/lib/render/audio-fades";
import { backgroundOpacityAt, backgroundSwitches, type BackgroundRun } from "@/lib/render/backgrounds";
import type { BackgroundAsset } from "@/lib/types";
import { countExport } from "@/lib/usage/count-export";
import {
  CANVAS_UNAVAILABLE_MESSAGE,
  ExportAbortError,
  WebCodecsUnsupportedError,
  type ExportInput,
  type ExportOptions,
  type ExportStage,
  type ExportProgress,
} from "@/lib/render/export-shared";

// Re-export the shared types/errors so existing importers of
// "@/lib/render/exporter" keep working unchanged.
export {
  ExportAbortError,
  type ExportInput,
  type ExportOptions,
  type ExportStage,
  type ExportProgress,
};

/**
 * Export dispatcher, fastest viable path first:
 *
 *  1. Off-main-thread WebCodecs (a dedicated worker) — fast and immune to
 *     background-tab throttling. Preferred whenever Worker + OffscreenCanvas +
 *     WebCodecs are available.
 *  2. In-thread WebCodecs — same deterministic encode on the main thread, for
 *     browsers with WebCodecs but no worker/OffscreenCanvas support.
 *  3. Realtime MediaRecorder + ffmpeg — last resort.
 *
 * `WebCodecsUnsupportedError` is only thrown during cheap setup (before any
 * heavy rendering), so falling back never doubles a long render. Any *other*
 * worker-path failure also falls back to the in-thread path (which the user has
 * confirmed working) rather than failing the export outright — except an
 * abort, which must surface as a cancellation.
 */
async function renderVideo(
  requested: ExportInput,
  opts: ExportOptions,
): Promise<Blob> {
  const input = { ...requested, config: await exportableConfig(requested.config) };
  if (isWorkerWebCodecsSupported()) {
    try {
      return await exportVideoWebCodecsWorker(input, opts);
    } catch (err) {
      if (err instanceof ExportAbortError) throw err;
      // Worker path unavailable or failed — drop to the in-thread encode.
      console.warn("[export] Worker WebCodecs path failed; falling back in-thread.", err);
    }
  }

  if (isWebCodecsExportSupported()) {
    try {
      return await exportVideoWebCodecs(input, opts);
    } catch (err) {
      if (err instanceof ExportAbortError) throw err;
      if (err instanceof WebCodecsUnsupportedError) {
        // Cheap setup-time bailout — safe to fall back to realtime capture.
        return await exportVideoRealtime(input, opts);
      }
      throw err;
    }
  }
  return await exportVideoRealtime(input, opts);
}

/** Make a video, counted against the plan's month unless it fails or is cancelled. */
export async function exportVideo(input: ExportInput, opts: ExportOptions): Promise<Blob> {
  const undoCount = await countExport(videoDurationMs(input.timeline));
  try {
    if (opts.signal?.aborted) throw new ExportAbortError();
    return await renderVideo(input, opts);
  } catch (err) {
    undoCount();
    throw err;
  }
}

/**
 * Pick the best supported mime type for MediaRecorder.
 *
 * WebM is preferred over MP4 — even on browsers (Chrome 130+, Safari) that can
 * record MP4 directly. MediaRecorder's MP4 is fragmented MP4 with no top-level
 * (moov/mvhd) duration: Chrome's own <video> reconstructs the duration by
 * scanning fragments (so the in-app preview looks correct), but most external
 * players read the empty mvhd duration and play the file far too fast / report a
 * fraction of the real length — this is the "46s downloads as a laggy 8s" bug.
 *
 * WebM recorded here is always passed through ffmpeg.wasm, which rebuilds a
 * clean constant-frame-rate MP4 with the correct duration from the WebM's
 * per-frame timestamps. MP4 stays as an absolute last resort (still normalized).
 */
function pickMimeType(): string {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4",
  ];
  if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported) {
    for (const type of candidates) {
      if (MediaRecorder.isTypeSupported(type)) return type;
    }
  }
  return "video/webm";
}

interface Drawable {
  image: HTMLImageElement | HTMLVideoElement;
  size: { width: number; height: number };
}

async function loadDrawable(background: BackgroundAsset): Promise<Drawable> {
  const url = resolveBackgroundUrl(background);
  if (background.type === "photo") {
    const image = await loadBackgroundImage(url);
    return {
      image,
      size: { width: image.naturalWidth || background.width, height: image.naturalHeight || background.height },
    };
  }
  const image = await createBackgroundVideo(url);
  // Chrome stops decoding a played <video> that isn't in the rendered DOM
  // tree once its buffer drains (frames freeze on the last decoded one).
  // Attach it 1px and invisible, but still "rendered", so playback keeps
  // advancing for the duration of the realtime capture.
  image.style.cssText =
    "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;z-index:-1;";
  document.body.appendChild(image);
  return {
    image,
    size: { width: image.videoWidth || background.width, height: image.videoHeight || background.height },
  };
}

/**
 * Realtime fallback export (canvas.captureStream + MediaRecorder + ffmpeg).
 * Resolves with an MP4 Blob. Used only when WebCodecs isn't available.
 */
async function exportVideoRealtime(
  input: ExportInput,
  opts: ExportOptions,
): Promise<Blob> {
  const { config, audioUrl, background, backgroundRuns, verses, compiledTimeline } = input;
  const timeline = compiledTimeline ?? input.timeline;
  const { onProgress, signal } = opts;

  if (signal?.aborted) throw new ExportAbortError();
  // Recording 2160p as it plays drops frames, and ffmpeg.wasm runs out of memory on it.
  if (config.resolution === "2160p") {
    throw new Error("This browser could not export at 2160p. Choose 1440p and export again.");
  }

  // ── Stage: preparing ──────────────────────────────────────────────────
  onProgress({ stage: "preparing", progress: 0 });

  await ensureFontsReady(verses);
  await loadLogo(config.branding);
  onProgress({ stage: "preparing", progress: 0.2 });

  const { width, height } = resolveExportDimensions(config.aspectRatio, config.resolution);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(CANVAS_UNAVAILABLE_MESSAGE);

  const runs: BackgroundRun[] = backgroundRuns ?? [{ background, startMs: 0, endMs: Infinity }];
  const switches = backgroundSwitches(runs);
  const drawables = new Map<string, Drawable>();
  for (const { background: asset } of runs) {
    if (asset && !drawables.has(asset.url)) drawables.set(asset.url, await loadDrawable(asset));
  }
  const videos = [...drawables.values()].flatMap(({ image }) => (image instanceof HTMLVideoElement ? [image] : []));
  const bgVideo = backgroundRuns ? null : (videos[0] ?? null);
  let shownRun = runs[0];
  /** What to draw at a moment of the video. */
  const backgroundAt = (sceneMs: number) => {
    const run = runs.findLast(({ startMs }) => startMs <= sceneMs) ?? runs[0];
    const drawable = run.background ? drawables.get(run.background.url) : undefined;
    if (run !== shownRun && run.background && drawable?.image instanceof HTMLVideoElement) {
      const sourceMs = (compiledTimeline && recitationPositionAtSceneMs(compiledTimeline, run.startMs)?.sourceMs) ?? 0;
      drawable.image.currentTime = syncedVideoTime(run.background, sourceMs / 1000) ?? 0;
    }
    shownRun = run;
    return {
      background: drawable?.image ?? null,
      backgroundSize: drawable?.size ?? null,
      backgroundOpacity: backgroundOpacityAt(switches, sceneMs),
    };
  };
  onProgress({ stage: "preparing", progress: 0.5 });

  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) throw new Error("This browser does not support Web Audio. Export in another browser.");
  const audioCtx = new AudioCtor();
  const destNode = audioCtx.createMediaStreamDestination();

  // When a compiled multi-clip/faded timeline is provided, play the assembled
  // AudioBuffer directly into the MediaStreamDestination so cuts + fades are exact.
  let audio: HTMLAudioElement | null = null;
  let bufferSource: AudioBufferSourceNode | null = null;
  const startSec = timeline.audioStartMs / 1000;

  if (compiledTimeline) {
    const pcm = await prepareExportPcm(input, signal);
    if (pcm.totalFrames > 0) {
      const audioBuf = audioCtx.createBuffer(pcm.numChannels, pcm.totalFrames, pcm.sampleRate);
      for (let c = 0; c < pcm.numChannels; c++) {
        const ch = new Float32Array(pcm.channelData[c].length);
        ch.set(pcm.channelData[c]);
        audioBuf.copyToChannel(ch, c);
      }
      bufferSource = audioCtx.createBufferSource();
      bufferSource.buffer = audioBuf;
      bufferSource.connect(destNode);
    }
  } else {
    audio = createAudioElement(audioUrl);
    await waitForAudioReady(audio, signal);
    try {
      audio.currentTime = startSec;
    } catch {
      /* seeking may settle asynchronously below */
    }
    const sourceNode = audioCtx.createMediaElementSource(audio);
    sourceNode.connect(destNode);
  }

  // A synced background starts at the matching moment and plays alongside the
  // realtime capture instead of looping.
  const firstPos = compiledTimeline ? recitationPositionAtSceneMs(compiledTimeline, 0) : null;
  const syncStartSec = background
    ? syncedVideoTime(background, firstPos ? firstPos.sourceMs / 1000 : startSec)
    : null;
  if (bgVideo && syncStartSec !== null) {
    bgVideo.loop = false;
    bgVideo.currentTime = syncStartSec;
  }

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
    content: verses[0],
    state: textStateAt(timeline, timeline.audioStartMs),
    ...backgroundAt(0),
  });

  onProgress({ stage: "preparing", progress: 1 });

  // ── Stage: rendering ──────────────────────────────────────────────────
  const durationMs = videoDurationMs(timeline);
  const endMs = timeline.audioEndMs + (timeline.endScreenMs ?? 0);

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

    let playbackStartCtxTime = 0;

    const finish = () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      audio?.pause();
      audio?.removeEventListener("ended", onEnded);
      try {
        bufferSource?.stop();
      } catch {
        /* ignore */
      }
      cleanupAbort();
      mixedStream.getTracks().forEach((t) => t.stop());
      for (const video of videos) {
        video.pause();
        video.remove();
      }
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
      reject(new Error("Recording stopped during export. Export the video again."));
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
    audio?.addEventListener("ended", onEnded);
    if (bufferSource) bufferSource.onended = onEnded;

    const drawAt = (ms: number) => {
      const state = textStateAt(timeline, ms);
      drawScene(ctx, width, height, { config, content: verses[state.index], state, ...backgroundAt(ms) });
    };

    const tick = () => {
      if (stopped) return;
      const audioMs = compiledTimeline
        ? Math.max(0, (audioCtx.currentTime - playbackStartCtxTime) * 1000)
        : (audio?.currentTime ?? 0) * 1000;
      const ended = compiledTimeline ? audioMs >= endMs : audioMs >= endMs || Boolean(audio?.ended);
      if (ended) {
        // Draw the final verse one last time, then stop.
        drawAt(endMs);
        onProgress({ stage: "rendering", progress: 1 });
        stop();
        return;
      }

      drawAt(audioMs);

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
        for (const video of videos) void video.play().catch(() => {});
        recorder.start();
        if (audioCtx.state === "suspended") void audioCtx.resume().catch(() => {});
        if (bufferSource) {
          playbackStartCtxTime = audioCtx.currentTime;
          bufferSource.start();
        } else if (audio) {
          const playPromise = audio.play();
          if (playPromise) void playPromise.catch((err) => {
            finish();
            try {
              if (recorder.state !== "inactive") recorder.stop();
            } catch {
              /* ignore */
            }
            settled = true;
            reject(err instanceof Error ? err : new Error("The recitation audio stopped playing during export. Export the video again."));
            return;
          });
        }
        rafId = requestAnimationFrame(tick);
      } catch (err) {
        finish();
        settled = true;
        reject(err instanceof Error ? err : new Error("Recording failed to start. Export the video again."));
      }
    };

    begin();
  });

  if (signal?.aborted) throw new ExportAbortError();

  // ── Stage: encoding ───────────────────────────────────────────────────
  // Always normalize through ffmpeg so the output is a clean, constant-frame-
  // rate MP4 with a correct top-level duration — never the raw MediaRecorder
  // container (whose duration metadata external players mis-read).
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
      reject(new Error("The recitation audio failed to load. Check your connection and export again."));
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
