/**
 * Dedicated encode worker for the deterministic WebCodecs exporter.
 *
 * The whole render+encode loop lives here, off the main thread. Two reasons:
 *
 *  1. Speed — compositing, the per-frame `VideoFrame` copy, and encode dispatch
 *     no longer contend with React/GC on the main thread, and an `OffscreenCanvas`
 *     keeps the frame copy GPU-side.
 *  2. No background-tab slowdown — a backgrounded tab throttles main-thread
 *     timers (`setTimeout`) to ~1 Hz and pauses `requestAnimationFrame`, which is
 *     exactly what crippled the old in-thread path. A worker isn't throttled, and
 *     backpressure here waits on the encoder's `dequeue` *event* (not a timer), so
 *     encoding runs at full speed whether or not the tab is visible.
 *
 * What the worker does NOT do: render the Arabic/translation text. Those fonts
 * are loaded through the document's Google Fonts <link>, invisible to a worker.
 * The main thread renders each ayah's text layer and streams it in as a bitmap
 * (`needText` → `text`); the worker just blits it.
 */

import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import { AUDIO_BITRATE } from "./webcodecs-worker-protocol";
import { backgroundOpacityAt } from "./backgrounds";
import { drawBackground } from "./draw";
import { textStateAt, textStateKey, type TextState } from "./text-state";
import type {
  HostToWorker,
  WorkerInitMessage,
  WorkerToHost,
} from "./webcodecs-worker-protocol";

/**
 * The DOM lib (not the webworker lib) is active in this project's tsconfig, so
 * `self` is typed as a Window. Narrow it structurally to the worker surface we
 * actually use; everything else (WebCodecs, OffscreenCanvas, ImageBitmap) comes
 * from the DOM lib and exists in the worker at runtime.
 */
interface WorkerScope {
  postMessage(message: WorkerToHost, transfer?: Transferable[]): void;
  addEventListener(type: "message", listener: (e: MessageEvent) => void): void;
}
const ctx = self as unknown as WorkerScope;

/** Cap encoder queue depth so we don't buffer the whole video in RAM. */
const MAX_QUEUE = 12;

function post(message: WorkerToHost, transfer?: Transferable[]): void {
  ctx.postMessage(message, transfer);
}

// Exactly one text-layer request is in flight at a time: the render loop awaits
// each one before continuing, and the active ayah index only advances, so a
// single resolver slot is sufficient.
let pendingTextResolve: ((bitmap: ImageBitmap) => void) | null = null;
function fetchText(state: TextState): Promise<ImageBitmap> {
  return new Promise((resolve) => {
    pendingTextResolve = resolve;
    post({ type: "needText", state });
  });
}

// Synced background frames follow the same one-in-flight pattern as text.
let pendingFrameResolve: ((bitmap: ImageBitmap | null) => void) | null = null;
function fetchFrame(frame: number): Promise<ImageBitmap | null> {
  return new Promise((resolve) => {
    pendingFrameResolve = resolve;
    post({ type: "needFrame", frame });
  });
}

/** Resolve once the encoder dequeues a frame — an event, so it isn't throttled. */
function whenDequeued(encoder: VideoEncoder | AudioEncoder): Promise<void> {
  return new Promise((resolve) => {
    encoder.addEventListener("dequeue", () => resolve(), { once: true });
  });
}
async function drainTo(encoder: VideoEncoder | AudioEncoder, max: number): Promise<void> {
  while (encoder.encodeQueueSize > max) {
    await whenDequeued(encoder);
  }
}

async function run(init: WorkerInitMessage): Promise<void> {
  const {
    width,
    height,
    fps,
    frameDurUs,
    keyframeInterval,
    bitrate,
    videoCodec,
    overlayOpacity,
    backgroundSwitches,
    timeline,
    totalFrames,
    audio,
    background,
  } = init;

  if (
    typeof VideoEncoder === "undefined" ||
    typeof OffscreenCanvas === "undefined" ||
    typeof VideoFrame === "undefined"
  ) {
    post({ type: "error", message: "WebCodecs/OffscreenCanvas unavailable in worker", unsupported: true });
    return;
  }

  const canvas = new OffscreenCanvas(width, height);
  const c2d = canvas.getContext("2d", { alpha: false });
  if (!c2d) {
    post({ type: "error", message: "Unable to acquire OffscreenCanvas 2D context", unsupported: true });
    return;
  }

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: "avc", width, height, frameRate: fps },
    ...(audio
      ? { audio: { codec: "aac" as const, numberOfChannels: audio.numChannels, sampleRate: audio.sampleRate } }
      : {}),
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });

  let encoderError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      encoderError = e instanceof Error ? e : new Error(String(e));
    },
  });
  videoEncoder.configure({
    codec: videoCodec,
    width,
    height,
    bitrate,
    framerate: fps,
    // Leave bitrateMode at the encoder default: requesting 'variable' drops
    // Windows/Chrome off the hardware encoder onto the slow software path.
    // Length-prefixed AVCC (decoderConfig.description) — required by the muxer.
    avc: { format: "avc" },
  });

  const staticBmp = background.kind === "static" ? background.bitmap : null;
  const bgFrames = background.kind === "frames" ? background.frames : null;
  const bgFps = background.kind === "frames" ? background.fps : 0;
  const streamed = background.kind === "stream";
  let streamFrame: ImageBitmap | null = null;

  let curTextKey = "";
  let curTextBmp: ImageBitmap | null = null;
  // Track the inputs of the last composite so we can skip redrawing when a frame
  // is identical to the one before it (a static background within one ayah
  // produces a long run of identical frames — only the per-timestamp VideoFrame
  // copy is then unavoidable).
  let lastBgKey = -1;
  let lastTextKey: string | null = null;

  try {
    post({ type: "progress", stage: "rendering", progress: 0 });

    for (let f = 0; f < totalFrames; f++) {
      if (encoderError) throw encoderError;

      const sceneSec = f / fps;
      const audioMs = timeline.audioStartMs + sceneSec * 1000;
      const textState = textStateAt(timeline, audioMs);
      const textKey = textStateKey(textState);

      if (textKey !== curTextKey) {
        const bmp = await fetchText(textState);
        curTextBmp?.close();
        curTextBmp = bmp;
        curTextKey = textKey;
      }

      if (streamed) {
        const next = await fetchFrame(f);
        if (next) {
          streamFrame?.close();
          streamFrame = next;
        }
      }
      const bgKey = streamed ? f : bgFrames ? Math.floor(sceneSec * bgFps) % bgFrames.length : 0;

      if (bgKey !== lastBgKey || textKey !== lastTextKey) {
        if (staticBmp) {
          c2d.drawImage(staticBmp, 0, 0);
        } else if (streamFrame) {
          drawBackground(c2d, width, height, {
            background: streamFrame,
            backgroundSize: { width: streamFrame.width, height: streamFrame.height },
            backgroundOpacity: backgroundOpacityAt(backgroundSwitches, sceneSec * 1000),
            overlayOpacity,
          });
        } else if (bgFrames) {
          const frame = bgFrames[bgKey];
          drawBackground(c2d, width, height, {
            background: frame,
            backgroundSize: { width: frame.width, height: frame.height },
            overlayOpacity,
          });
        } else {
          drawBackground(c2d, width, height, { background: null, backgroundSize: null, overlayOpacity });
        }
        if (curTextBmp) c2d.drawImage(curTextBmp, 0, 0);
        lastBgKey = bgKey;
        lastTextKey = textKey;
      }

      const vframe = new VideoFrame(canvas, {
        timestamp: Math.round(f * frameDurUs),
        duration: Math.round(frameDurUs),
      });
      videoEncoder.encode(vframe, { keyFrame: f % keyframeInterval === 0 });
      vframe.close();

      await drainTo(videoEncoder, MAX_QUEUE);

      if (f % 16 === 0) post({ type: "progress", stage: "rendering", progress: f / totalFrames });
    }
    post({ type: "progress", stage: "rendering", progress: 1 });

    // ── Audio (AAC) ───────────────────────────────────────────────────────
    post({ type: "progress", stage: "encoding", progress: 0 });
    if (audio && audio.totalAudioFrames > 0) {
      const audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (e) => {
          encoderError = e instanceof Error ? e : new Error(String(e));
        },
      });
      audioEncoder.configure({
        codec: "mp4a.40.2",
        sampleRate: audio.sampleRate,
        numberOfChannels: audio.numChannels,
        bitrate: AUDIO_BITRATE,
      });

      const blockSize = Math.max(1024, Math.round(audio.sampleRate / 10));
      const total = audio.totalAudioFrames;
      const nch = audio.numChannels;
      const chans = audio.channelData;
      let processed = 0;
      while (processed < total) {
        if (encoderError) throw encoderError;
        const blk = Math.min(blockSize, total - processed);
        const planar = new Float32Array(blk * nch);
        for (let c = 0; c < nch; c++) {
          planar.set(chans[c].subarray(processed, processed + blk), c * blk);
        }
        const timestamp = Math.round((processed / audio.sampleRate) * 1_000_000);
        const audioData = new AudioData({
          format: "f32-planar",
          sampleRate: audio.sampleRate,
          numberOfFrames: blk,
          numberOfChannels: nch,
          timestamp,
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
        await drainTo(audioEncoder, MAX_QUEUE);
        processed += blk;
        post({ type: "progress", stage: "encoding", progress: 0.7 * (processed / total) });
      }
      await audioEncoder.flush();
      audioEncoder.close();
    }

    post({ type: "progress", stage: "encoding", progress: 0.85 });
    if (encoderError) throw encoderError;
    await videoEncoder.flush();
    if (encoderError) throw encoderError;
    videoEncoder.close();

    muxer.finalize();
    post({ type: "progress", stage: "encoding", progress: 1 });

    const { buffer } = muxer.target as ArrayBufferTarget;
    post({ type: "done", buffer }, [buffer]);
  } finally {
    try {
      if (videoEncoder.state !== "closed") videoEncoder.close();
    } catch {
      /* ignore */
    }
    curTextBmp?.close();
    streamFrame?.close();
    if (bgFrames) {
      for (const b of bgFrames) {
        try {
          b.close();
        } catch {
          /* ignore */
        }
      }
    }
    staticBmp?.close();
  }
}

ctx.addEventListener("message", (e: MessageEvent) => {
  const msg = e.data as HostToWorker;
  if (msg.type === "init") {
    void run(msg).catch((err) => {
      post({ type: "error", message: err instanceof Error ? err.message : String(err) });
    });
  } else if (msg.type === "frame") {
    const resolve = pendingFrameResolve;
    pendingFrameResolve = null;
    resolve?.(msg.bitmap);
  } else if (msg.type === "text") {
    const resolve = pendingTextResolve;
    pendingTextResolve = null;
    resolve?.(msg.bitmap);
  }
});
