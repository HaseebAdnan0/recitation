/**
 * Deterministic, non-realtime video exporter built on the WebCodecs API.
 *
 * Unlike the realtime MediaRecorder pipeline, this renders the timeline frame
 * by frame at a fixed 30fps: every output frame is drawn, handed to a
 * `VideoEncoder` with an exact presentation timestamp, and muxed into MP4. The
 * recitation audio is decoded, sliced to the selected span, and encoded to AAC
 * by an `AudioEncoder`. Because we control every timestamp, the result has an
 * exact duration (no realtime frame-drop drift) and the background video is
 * seeked per-frame (so it can never stall/freeze the way a played-back,
 * off-DOM <video> does during realtime capture).
 *
 * Output is muxed directly to MP4 with mp4-muxer — no ffmpeg.wasm download.
 *
 * Browser support: Chrome/Edge (and Safari 16.4+) expose WebCodecs. Where it's
 * missing or H.264/AAC can't be configured, `exportVideoWebCodecs` throws
 * `WebCodecsUnsupportedError` during its cheap setup phase and the dispatcher
 * falls back to the realtime path.
 */

import { decodeAudioSpan } from "@/lib/clips/audio-span";
import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import { AUDIO_BITRATE } from "@/lib/render/webcodecs-worker-protocol";
import { resolveExportDimensions } from "@/lib/utils";
import { drawBackground, drawTextLayer, ensureFontsReady } from "@/lib/render/draw";
import { videoDurationMs } from "@/lib/render/timing";
import { textStateAt, textStateKey, type TextState } from "@/lib/render/text-state";
import {
  assembleTimelinePcm,
  type AudioSlice,
  sourcePositionAtSceneMs,
  type PlanarPcm,
  type SourcePcm,
} from "@/lib/render/audio-fades";
import {
  localMediaFor,
  resolveBackgroundUrl,
  loadBackgroundImage,
  createBackgroundVideo,
  syncedVideoTime,
} from "@/lib/render/media";
import {
  CANVAS_UNAVAILABLE_MESSAGE,
  ExportAbortError,
  WebCodecsUnsupportedError,
  fitWithin,
  type ExportInput,
  type ExportOptions,
} from "@/lib/render/export-shared";
import { backgroundOpacityAt, backgroundSwitches } from "@/lib/render/backgrounds";
import { openBackgroundFrames } from "@/lib/render/background-frames";
import { openSyncedFrames, type SyncedFrames } from "@/lib/render/synced-frames";
import type {
  WorkerAudioPayload,
  WorkerBackground,
  WorkerInitMessage,
  WorkerToHost,
} from "@/lib/render/webcodecs-worker-protocol";

const FPS = 30;
const FRAME_DUR_US = 1_000_000 / FPS;
/**
 * Keyframe every 5 seconds. Recitation video is near-static (slow background +
 * per-ayah text), so sparse keyframes shrink the file with no visible cost for
 * download-and-watch playback.
 */
const KEYFRAME_INTERVAL = FPS * 5;
/**
 * Target bits-per-pixel-per-frame. Starfield and textured backgrounds are fine
 * noise that a starved encoder smears, and YouTube re-encodes on top, so this
 * follows YouTube's upload guidance: ~6 Mbps at 1080p, ~11 Mbps at 1440p.
 */
const BITS_PER_PIXEL_FRAME = 0.1;
const MIN_VIDEO_BITRATE = 1_200_000;
/** YouTube's recommended ceiling for 1440p at 30fps. */
const MAX_VIDEO_BITRATE = 16_000_000;
/** Cap encoder queue depth so we don't buffer the whole video in RAM. */
const MAX_QUEUE = 12;
/**
 * Background seek rate for the (rare, unreachable-in-practice) in-thread
 * defensive branch that seeks per render frame. The cache below is always built
 * at the full output FPS, so this only matters if caching is somehow skipped.
 */
const BG_SAMPLE_FPS = 15;
/** Longest edge of cached background frames (downscaled to bound memory). */
const BG_CACHE_MAX_EDGE = 1920;
/**
 * Memory budget for the looping-background frame cache (~768 MB). The cache is
 * ALWAYS sampled at the full output FPS (never choppy); when a loop is too long
 * to fit the budget at 30fps we cache a 30fps *prefix* and loop that shorter
 * segment instead of lowering the frame rate. At BG_CACHE_MAX_EDGE this fits a
 * ~4s 30fps loop — long enough to read as continuous decorative motion.
 */
const BG_CACHE_BUDGET_BYTES = 768 * 1024 * 1024;

function videoBitrate(width: number, height: number): number {
  const target = Math.round(width * height * FPS * BITS_PER_PIXEL_FRAME);
  return Math.min(MAX_VIDEO_BITRATE, Math.max(MIN_VIDEO_BITRATE, target));
}

/** Feature-detect the WebCodecs + VideoFrame/AudioData surface we rely on. */
export function isWebCodecsExportSupported(): boolean {
  return (
    typeof VideoEncoder !== "undefined" &&
    typeof AudioEncoder !== "undefined" &&
    typeof VideoFrame !== "undefined" &&
    typeof AudioData !== "undefined" &&
    typeof EncodedVideoChunk !== "undefined"
  );
}

/**
 * Whether we can run the off-main-thread worker path: a module Worker plus
 * OffscreenCanvas (for compositing in the worker and for streaming text layers
 * from the main thread), on top of the WebCodecs surface above.
 */
export function isWorkerWebCodecsSupported(): boolean {
  return (
    typeof Worker !== "undefined" &&
    typeof OffscreenCanvas !== "undefined" &&
    isWebCodecsExportSupported()
  );
}

/**
 * H.264 profiles to try, widest-compatibility first. Level 4.0 covers up to
 * ~1920×1080 (8192 macroblocks); 720p/1080p exports use these.
 */
const AVC_CODECS = [
  "avc1.640028", // High @ 4.0
  "avc1.4d0028", // Main @ 4.0
  "avc1.42e028", // Baseline @ 4.0
  "avc1.640020", // High @ 3.2
  "avc1.4d0020", // Main @ 3.2
  "avc1.42e01f", // Baseline @ 3.1
  "avc1.42001f", // Constrained Baseline @ 3.1
];

/**
 * Level 5.x profiles for frames that exceed level 4.0's 8192-macroblock limit
 * (e.g. 1440p = 2560×1440 = 14400 macroblocks). Tried first for big frames.
 */
const AVC_CODECS_HIGH_LEVEL = [
  "avc1.640032", // High @ 5.0
  "avc1.4d0032", // Main @ 5.0
  "avc1.640033", // High @ 5.1
  "avc1.4d0033", // Main @ 5.1
];

async function pickVideoCodec(
  width: number,
  height: number,
  bitrate: number,
): Promise<string | null> {
  const macroblocks = Math.ceil(width / 16) * Math.ceil(height / 16);
  // Frames larger than level 4.0 allows (≈1080p) must use a level-5.x profile,
  // so try those first; otherwise prefer the widely-compatible 4.0 profiles.
  const candidates =
    macroblocks > 8192
      ? [...AVC_CODECS_HIGH_LEVEL, ...AVC_CODECS]
      : [...AVC_CODECS, ...AVC_CODECS_HIGH_LEVEL];
  for (const codec of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: FPS,
      });
      if (support.supported) return codec;
    } catch {
      /* try next */
    }
  }
  return null;
}

/** Resolve once the encoder dequeues a frame — an event, so it isn't throttled. */
function whenDequeued(encoder: VideoEncoder | AudioEncoder): Promise<void> {
  return new Promise((resolve) => {
    encoder.addEventListener("dequeue", () => resolve(), { once: true });
  });
}

/**
 * Yield until the encoder's queue drains below `max`, so RAM stays bounded.
 *
 * Waits on the encoder's `dequeue` *event* rather than a `setTimeout`: a
 * backgrounded tab throttles timers to ~1 Hz (which used to stall the whole
 * encode), but event dispatch isn't throttled, so backpressure keeps pace even
 * when the tab is hidden.
 */
async function drainTo(
  encoder: VideoEncoder | AudioEncoder,
  max: number,
): Promise<void> {
  while (encoder.encodeQueueSize > max) {
    await whenDequeued(encoder);
  }
}

/**
 * Seek a (paused, possibly off-DOM) video to `timeSec` and resolve once the
 * frame is decoded and ready for `drawImage`. Resolves on the `seeked` event,
 * with a timeout backstop so a missed event can never deadlock the render.
 */
function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    const dur = video.duration || 0;
    const target = dur > 0 ? Math.min(Math.max(0, timeSec), dur - 1e-3) : 0;
    if (Math.abs(video.currentTime - target) < 1e-4) {
      resolve();
      return;
    }
    let done = false;
    const settle = () => {
      if (done) return;
      done = true;
      video.removeEventListener("seeked", settle);
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(settle, 1000);
    video.addEventListener("seeked", settle);
    try {
      video.currentTime = target;
    } catch {
      settle();
    }
  });
}


/** Decode an audio URL to an AudioBuffer (whole file). */
async function decodeAudio(
  url: string,
  signal: AbortSignal | undefined,
): Promise<AudioBuffer> {
  const res = await fetch(url, { signal });
  const bytes = await res.arrayBuffer();
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtor) throw new WebCodecsUnsupportedError("WebAudio is unavailable");
  const ctx = new AudioCtor();
  try {
    // decodeAudioData wants its own copy of the buffer.
    return await ctx.decodeAudioData(bytes);
  } finally {
    void ctx.close().catch(() => {});
  }
}

/** Decode just the audio each slice plays, as decoding a whole long recording runs out of memory. */
async function decodeSlices(
  slices: AudioSlice[],
  urlOf: (sourceId: string) => string,
  signal: AbortSignal | undefined,
): Promise<SourcePcm[]> {
  const { Input, ALL_FORMATS, BlobSource } = await import("mediabunny");
  const cuts: SourcePcm[] = new Array(slices.length);
  for (const sourceId of new Set(slices.map((slice) => slice.sourceId))) {
    if (signal?.aborted) throw new ExportAbortError();
    const url = urlOf(sourceId);
    const blob = localMediaFor(url) ?? (await (await fetch(url, { signal })).blob());
    const media = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) });
    try {
      const track = await media.getPrimaryAudioTrack().catch(() => null);
      const whole = track && (await track.canDecode()) ? null : await decodeAudio(url, signal);
      for (const [i, slice] of slices.entries()) {
        if (slice.sourceId !== sourceId) continue;
        const startSec = slice.sourceStartMs / 1000;
        const endSec = slice.sourceEndMs / 1000;
        cuts[i] = whole ? cutBuffer(whole, startSec, endSec) : await decodeAudioSpan(track!, startSec, endSec, signal);
      }
    } catch (err) {
      if (signal?.aborted) throw new ExportAbortError();
      throw err;
    } finally {
      media.dispose();
    }
  }
  return cuts;
}

function cutBuffer(buffer: AudioBuffer, startSec: number, endSec: number): SourcePcm {
  const { sampleRate } = buffer;
  const start = Math.floor(startSec * sampleRate);
  const end = Math.ceil(endSec * sampleRate);
  const channelData = Array.from({ length: buffer.numberOfChannels }, (_, channel) =>
    buffer.getChannelData(channel).subarray(start, end),
  );
  return { sampleRate, channelData };
}

/** The same audio with silence after it. */
function addSilence(pcm: PlanarPcm, ms: number): PlanarPcm {
  const totalFrames = pcm.totalFrames + Math.round((ms / 1000) * pcm.sampleRate);
  const channelData = pcm.channelData.map((samples) => {
    const longer = new Float32Array(totalFrames);
    longer.set(samples);
    return longer;
  });
  return { ...pcm, channelData, totalFrames };
}

/**
 * Decode every audio source referenced by `input` and assemble the final
 * planar PCM (handling multi-clip cuts, silence padding, and fade-in/fade-out).
 */
export async function prepareExportPcm(
  input: ExportInput,
  signal: AbortSignal | undefined,
): Promise<PlanarPcm> {
  const { compiledTimeline, audioUrl, audioUrls, timeline } = input;
  if (compiledTimeline && compiledTimeline.slices.length > 0) {
    const cuts = await decodeSlices(compiledTimeline.slices, (id) => audioUrls?.[id] ?? audioUrl, signal);
    const channels = Math.max(...cuts.map(({ channelData }) => channelData.length));
    // Each slice now has audio of its own, starting at zero.
    const slices = compiledTimeline.slices.map((slice, i) => ({
      ...slice,
      sourceId: String(i),
      sourceStartMs: 0,
      sourceEndMs: slice.sourceEndMs - slice.sourceStartMs,
    }));
    const sources = new Map(cuts.map((cut, i) => [String(i), cut]));
    const pcm = assembleTimelinePcm({ ...compiledTimeline, slices }, sources, cuts[0].sampleRate, channels);
    return addSilence(pcm, compiledTimeline.endScreenMs ?? 0);
  }

  const audioBuffer = await decodeAudio(audioUrl, signal);
  const sampleRate = audioBuffer.sampleRate;
  const numChannels = Math.min(2, audioBuffer.numberOfChannels);
  const startSample = Math.max(0, Math.floor((timeline.audioStartMs / 1000) * sampleRate));
  const endSample = Math.min(audioBuffer.length, Math.ceil((timeline.audioEndMs / 1000) * sampleRate));
  const totalFrames = Math.max(0, endSample - startSample);
  const channelData: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channelData.push(new Float32Array(audioBuffer.getChannelData(c).subarray(startSample, endSample)));
  }
  return { sampleRate, numChannels, channelData, totalFrames };
}

/**
 * Render + encode the whole export deterministically and resolve with an MP4
 * Blob. Throws `WebCodecsUnsupportedError` (during setup, before any heavy
 * work) when the browser can't encode H.264/AAC; throws `ExportAbortError`
 * when the signal aborts.
 */
export async function exportVideoWebCodecs(
  input: ExportInput,
  opts: ExportOptions,
): Promise<Blob> {
  const { config, background, backgroundRuns, verses, compiledTimeline } = input;
  const timeline = compiledTimeline ?? input.timeline;
  const { onProgress, signal } = opts;

  const throwIfAborted = () => {
    if (signal?.aborted) throw new ExportAbortError();
  };
  throwIfAborted();

  if (!isWebCodecsExportSupported()) {
    throw new WebCodecsUnsupportedError();
  }

  // ── Stage: preparing ──────────────────────────────────────────────────
  onProgress({ stage: "preparing", progress: 0 });

  const { width, height } = resolveExportDimensions(config.aspectRatio, config.resolution);
  const bitrate = videoBitrate(width, height);

  // Probe H.264 support up front — cheap, and lets us fall back before any
  // rendering happens.
  const videoCodec = await pickVideoCodec(width, height, bitrate);
  if (!videoCodec) {
    throw new WebCodecsUnsupportedError("No supported H.264 encoder configuration");
  }
  onProgress({ stage: "preparing", progress: 0.1 });

  await ensureFontsReady(verses);
  onProgress({ stage: "preparing", progress: 0.2 });

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error(CANVAS_UNAVAILABLE_MESSAGE);

  // Background drawable (image or video).
  let drawable: CanvasImageSource | null = null;
  let backgroundSize: { width: number; height: number } | null = null;
  let bgVideo: HTMLVideoElement | null = null;
  if (background && !backgroundRuns) {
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
  throwIfAborted();
  onProgress({ stage: "preparing", progress: 0.4 });

  // Decode + assemble audio for the selected span (including combined clips & fades).
  const pcm = await prepareExportPcm(input, signal);
  throwIfAborted();
  onProgress({ stage: "preparing", progress: 0.8 });

  const sampleRate = pcm.sampleRate;
  const numChannels = pcm.numChannels;
  const totalAudioFrames = pcm.totalFrames;

  // Probe AAC support (now that we know the real sample rate) before the
  // expensive video render, so a fallback doesn't waste a long render.
  let audioSupported = false;
  if (totalAudioFrames > 0) {
    try {
      const aac = await AudioEncoder.isConfigSupported({
        codec: "mp4a.40.2",
        sampleRate,
        numberOfChannels: numChannels,
        bitrate: AUDIO_BITRATE,
      });
      audioSupported = !!aac.supported;
    } catch {
      audioSupported = false;
    }
    if (!audioSupported) {
      throw new WebCodecsUnsupportedError("No supported AAC encoder configuration");
    }
  }

  // ── Muxer + encoders ──────────────────────────────────────────────────
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: "avc", width, height, frameRate: FPS },
    ...(audioSupported
      ? { audio: { codec: "aac" as const, numberOfChannels: numChannels, sampleRate } }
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
    framerate: FPS,
    // NOTE: leave bitrateMode at the encoder default. Explicitly requesting
    // 'variable' makes Windows/Chrome drop off the hardware encoder onto the
    // (far slower) software path, because the MediaFoundation H.264 encoder
    // typically only advertises CBR. We get the file-size win from the lower
    // `bitrate` target instead.
    // Length-prefixed AVCC (with decoderConfig.description) — required by the muxer.
    avc: { format: "avc" },
  });

  // Text overlay cached on a transparent layer until the words, highlight or
  // fade change, so we skip re-measuring/re-rendering shadowed text (the most
  // expensive 2D op) on most frames.
  const textCanvas = document.createElement("canvas");
  textCanvas.width = width;
  textCanvas.height = height;
  const tctx = textCanvas.getContext("2d");
  if (!tctx) throw new Error(CANVAS_UNAVAILABLE_MESSAGE);
  let cachedTextKey = "";
  const ensureTextLayer = (state: TextState) => {
    const key = textStateKey(state);
    if (key === cachedTextKey) return;
    tctx.clearRect(0, 0, width, height);
    drawTextLayer(tctx, width, height, { config, content: verses[state.index] ?? verses[0], state });
    cachedTextKey = key;
  };

  // Static background (image / none): composite background + overlay ONCE and
  // blit it each frame.
  let staticBg: HTMLCanvasElement | null = null;
  if (!bgVideo && !backgroundRuns) {
    staticBg = document.createElement("canvas");
    staticBg.width = width;
    staticBg.height = height;
    const sctx = staticBg.getContext("2d", { alpha: false });
    if (!sctx) throw new Error(CANVAS_UNAVAILABLE_MESSAGE);
    drawBackground(sctx, width, height, {
      background: drawable,
      backgroundSize,
      overlayOpacity: config.overlayOpacity,
    });
  }

  // Looping video background: decode its unique loop frames once at the FULL
  // output FPS (downscaled) and reuse them across every repeat — turning
  // O(totalFrames) seeks into O(loopFrames). The cache is always sampled at 30fps
  // so background motion is never choppy; if the whole loop won't fit the memory
  // budget at 30fps we cache a 30fps prefix and loop that shorter segment.
  let runFrames: SyncedFrames | null = null;
  let runFrame: ImageBitmap | null = null;
  let bgCache: ImageBitmap[] | null = null;
  const bgCacheFps = FPS;
  const bgDuration = bgVideo?.duration || 0;
  // A synced background is as long as the clip, so it is seeked, never cached.
  const syncStartSec = background ? syncedVideoTime(background, timeline.audioStartMs / 1000) : null;
  if (bgVideo && bgDuration > 0 && syncStartSec === null) {
    const cacheSize = fitWithin(
      bgVideo.videoWidth || width,
      bgVideo.videoHeight || height,
      BG_CACHE_MAX_EDGE,
    );
    const bytesPerFrame = cacheSize.width * cacheSize.height * 4;
    const maxFrames = Math.max(1, Math.floor(BG_CACHE_BUDGET_BYTES / bytesPerFrame));
    const count = Math.min(Math.max(1, Math.ceil(bgDuration * FPS)), maxFrames);
    const frames: ImageBitmap[] = [];
    for (let i = 0; i < count; i++) {
      throwIfAborted();
      await seekVideo(bgVideo, Math.min(bgDuration - 1e-3, i / FPS));
      frames.push(
        await createImageBitmap(bgVideo, {
          resizeWidth: cacheSize.width,
          resizeHeight: cacheSize.height,
          resizeQuality: "medium",
        }),
      );
      if (i % 4 === 0) {
        onProgress({ stage: "preparing", progress: 0.8 + 0.18 * (i / count) });
      }
    }
    bgCache = frames;
  }
  onProgress({ stage: "preparing", progress: 1 });

  try {
    // ── Stage: rendering (video frames) ─────────────────────────────────
    const totalFrames = Math.max(1, Math.round((videoDurationMs(timeline) / 1000) * FPS));
    // Seek fallback: only re-seek every Nth frame (≈ BG_SAMPLE_FPS), holding
    // the last decoded frame in between.
    const seekStep = Math.max(1, Math.round(FPS / BG_SAMPLE_FPS));
    let lastSeekFrame = -seekStep;
    const switches = backgroundSwitches(backgroundRuns ?? []);
    if (backgroundRuns && compiledTimeline) {
      runFrames = openBackgroundFrames(backgroundRuns, {
        fps: FPS,
        frameCount: totalFrames,
        width,
        height,
        maxVideoEdge: Math.max(width, height),
        timeline: compiledTimeline,
        signal,
      });
    }

    for (let f = 0; f < totalFrames; f++) {
      throwIfAborted();
      if (encoderError) throw encoderError;

      const sceneSec = f / FPS;
      const audioMs = timeline.audioStartMs + sceneSec * 1000;

      // ── Background layer ──
      if (runFrames) {
        const next = await runFrames.next();
        if (next) {
          runFrame?.close();
          runFrame = next;
        }
        drawBackground(ctx, width, height, {
          background: runFrame,
          backgroundSize: runFrame && { width: runFrame.width, height: runFrame.height },
          backgroundOpacity: backgroundOpacityAt(switches, sceneSec * 1000),
          overlayOpacity: config.overlayOpacity,
        });
      } else if (staticBg) {
        ctx.drawImage(staticBg, 0, 0);
      } else if (bgCache) {
        const bmp = bgCache[Math.floor(sceneSec * bgCacheFps) % bgCache.length];
        drawBackground(ctx, width, height, {
          background: bmp,
          backgroundSize: { width: bmp.width, height: bmp.height },
          overlayOpacity: config.overlayOpacity,
        });
      } else if (bgVideo && bgDuration > 0) {
        if (f - lastSeekFrame >= seekStep) {
          let targetSec = sceneSec % bgDuration;
          if (syncStartSec !== null && background) {
            if (compiledTimeline) {
              const pos = sourcePositionAtSceneMs(compiledTimeline, sceneSec * 1000);
              const synced = pos ? syncedVideoTime(background, pos.sourceMs / 1000) : null;
              targetSec = Math.min(bgDuration, synced ?? syncStartSec + sceneSec);
            } else {
              targetSec = Math.min(bgDuration, syncStartSec + sceneSec);
            }
          }
          await seekVideo(bgVideo, targetSec);
          lastSeekFrame = f;
        }
        drawBackground(ctx, width, height, {
          background: bgVideo,
          backgroundSize,
          overlayOpacity: config.overlayOpacity,
        });
      } else {
        drawBackground(ctx, width, height, {
          background: null,
          backgroundSize: null,
          overlayOpacity: config.overlayOpacity,
        });
      }

      // ── Text layer ──
      ensureTextLayer(textStateAt(timeline, audioMs));
      ctx.drawImage(textCanvas, 0, 0);

      const frame = new VideoFrame(canvas, {
        timestamp: Math.round(f * FRAME_DUR_US),
        duration: Math.round(FRAME_DUR_US),
      });
      videoEncoder.encode(frame, { keyFrame: f % KEYFRAME_INTERVAL === 0 });
      frame.close();

      await drainTo(videoEncoder, MAX_QUEUE);

      if (f % 8 === 0) {
        onProgress({ stage: "rendering", progress: f / totalFrames });
      }
    }
    onProgress({ stage: "rendering", progress: 1 });

    // ── Stage: encoding (audio + flush + mux) ───────────────────────────
    onProgress({ stage: "encoding", progress: 0 });

    if (audioSupported && totalAudioFrames > 0) {
      const audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (e) => {
          encoderError = e instanceof Error ? e : new Error(String(e));
        },
      });
      audioEncoder.configure({
        codec: "mp4a.40.2",
        sampleRate,
        numberOfChannels: numChannels,
        bitrate: AUDIO_BITRATE,
      });

      // Feed planar f32 in ~0.1s blocks with monotonically increasing timestamps.
      const blockSize = Math.max(1024, Math.round(sampleRate / 10));
      const channelData = pcm.channelData;

      let processed = 0;
      while (processed < totalAudioFrames) {
        throwIfAborted();
        if (encoderError) throw encoderError;

        const blockFrames = Math.min(blockSize, totalAudioFrames - processed);
        const planar = new Float32Array(blockFrames * numChannels);
        for (let c = 0; c < numChannels; c++) {
          planar.set(channelData[c].subarray(processed, processed + blockFrames), c * blockFrames);
        }
        const timestamp = Math.round((processed / sampleRate) * 1_000_000);
        const audioData = new AudioData({
          format: "f32-planar",
          sampleRate,
          numberOfFrames: blockFrames,
          numberOfChannels: numChannels,
          timestamp,
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
        await drainTo(audioEncoder, MAX_QUEUE);

        processed += blockFrames;
        onProgress({
          stage: "encoding",
          progress: 0.7 * (processed / totalAudioFrames),
        });
      }
      await audioEncoder.flush();
      audioEncoder.close();
    }

    onProgress({ stage: "encoding", progress: 0.85 });
    await videoEncoder.flush();
    if (encoderError) throw encoderError;
    videoEncoder.close();

    muxer.finalize();
    onProgress({ stage: "encoding", progress: 1 });

    const { buffer } = muxer.target;
    return new Blob([buffer], { type: "video/mp4" });
  } finally {
    runFrames?.dispose();
    runFrame?.close();
    // Best-effort teardown (no-ops if already closed).
    try {
      if (videoEncoder.state !== "closed") videoEncoder.close();
    } catch {
      /* ignore */
    }
    if (bgCache) {
      for (const bmp of bgCache) {
        try {
          bmp.close();
        } catch {
          /* ignore */
        }
      }
      bgCache = null;
    }
    bgVideo?.removeAttribute("src");
  }
}

/**
 * Off-main-thread WebCodecs export. Identical output to {@link exportVideoWebCodecs},
 * but the render+encode loop runs in a dedicated worker (`webcodecs-worker.ts`)
 * so it's faster (no main-thread contention; GPU-side `VideoFrame` copies) and —
 * the key fix — it doesn't slow down when the tab is backgrounded.
 *
 * Division of labour:
 *  - Main thread (here): everything DOM-bound — probe codecs, decode the
 *    background video/image into transferable bitmaps, decode + slice the audio,
 *    and render each ayah's text layer on demand (the fonts only exist on the
 *    document, so the worker can't draw text itself).
 *  - Worker: compositing + H.264/AAC encode + MP4 mux.
 *
 * Throws `WebCodecsUnsupportedError` during its cheap setup phase when the
 * worker path isn't available, so the dispatcher can fall back without having
 * wasted a render.
 */
export async function exportVideoWebCodecsWorker(
  input: ExportInput,
  opts: ExportOptions,
): Promise<Blob> {
  const { config, background, backgroundRuns, verses, compiledTimeline } = input;
  const timeline = compiledTimeline ?? input.timeline;
  const { onProgress, signal } = opts;

  const throwIfAborted = () => {
    if (signal?.aborted) throw new ExportAbortError();
  };
  throwIfAborted();

  if (!isWorkerWebCodecsSupported()) {
    throw new WebCodecsUnsupportedError("Worker/OffscreenCanvas WebCodecs unavailable");
  }

  // ── Stage: preparing (all main-thread / DOM work) ─────────────────────────
  onProgress({ stage: "preparing", progress: 0 });

  const { width, height } = resolveExportDimensions(config.aspectRatio, config.resolution);
  const bitrate = videoBitrate(width, height);

  const videoCodec = await pickVideoCodec(width, height, bitrate);
  if (!videoCodec) {
    throw new WebCodecsUnsupportedError("No supported H.264 encoder configuration");
  }
  onProgress({ stage: "preparing", progress: 0.1 });

  await ensureFontsReady(verses);
  onProgress({ stage: "preparing", progress: 0.15 });

  let staticBitmap: ImageBitmap | null = null;
  let framesBitmaps: ImageBitmap[] | null = null;
  let framesFps = 0;
  let bgVideo: HTMLVideoElement | null = null;
  let syncedFrames: SyncedFrames | null = null;
  const totalFrames = Math.max(1, Math.round((videoDurationMs(timeline) / 1000) * FPS));
  // Flag flips true the instant the bitmaps are transferred to the worker; until
  // then a thrown error (e.g. abort) must close them to avoid leaking GPU memory.
  let transferred = false;

  try {
    // ── Background → transferable bitmap(s) ─────────────────────────────────
    // Pick a downscaled frame size + frame count for the looping-video cache that
    // fits the memory budget. We cache the loop's unique frames once and reuse
    // them across repeats (the worker can't seek a <video>). Frames are ALWAYS
    // sampled at the full output FPS so motion is never choppy; if the whole loop
    // won't fit the budget at 30fps we cache a 30fps prefix (count = maxFrames)
    // and the worker loops that shorter segment. Shared by fast decode + fallback.
    const planBgCache = (natW: number, natH: number, loopDur: number) => {
      const cacheSize = fitWithin(natW, natH, BG_CACHE_MAX_EDGE);
      const bytesPerFrame = cacheSize.width * cacheSize.height * 4;
      const maxFrames = Math.max(1, Math.floor(BG_CACHE_BUDGET_BYTES / bytesPerFrame));
      const count = Math.min(Math.max(1, Math.ceil(loopDur * FPS)), maxFrames);
      return { cacheSize, count };
    };

    const syncStartSec = background ? syncedVideoTime(background, timeline.audioStartMs / 1000) : null;
    if (backgroundRuns && compiledTimeline) {
      syncedFrames = openBackgroundFrames(backgroundRuns, {
        fps: FPS,
        frameCount: totalFrames,
        width,
        height,
        maxVideoEdge: Math.max(width, height),
        timeline: compiledTimeline,
        signal,
      });
    } else if (background?.type === "video" && syncStartSec !== null) {
      // Synced to the recitation: stream one frame per output frame on demand.
      const timestampAtFrame = compiledTimeline
        ? (frameIdx: number) => {
            const pos = sourcePositionAtSceneMs(compiledTimeline, (frameIdx / FPS) * 1000);
            return pos ? (syncedVideoTime(background, pos.sourceMs / 1000) ?? 0) : 0;
          }
        : undefined;
      syncedFrames = await openSyncedFrames(resolveBackgroundUrl(background), {
        startSec: syncStartSec,
        fps: FPS,
        frameCount: totalFrames,
        maxEdge: Math.max(width, height),
        timestampAtFrame,
        signal,
      });
    } else if (background && background.type === "video") {
      const url = resolveBackgroundUrl(background);
      try {
        // ── Fast path: decode the loop in presentation order with a real
        // VideoDecoder (via mediabunny), each packet decoded at most once —
        // dramatically faster than seeking the <video> once per cached frame,
        // which is what made "preparing" slow for video backgrounds. Loaded
        // lazily so it only ships when a video background is actually exported.
        const { Input, ALL_FORMATS, BlobSource, CanvasSink } = await import("mediabunny");
        const resp = await fetch(url, signal ? { signal } : undefined);
        if (!resp.ok) throw new Error(`background fetch failed (${resp.status})`);
        const blob = await resp.blob();
        throwIfAborted();

        const media = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) });
        try {
          const vTrack = await media.getPrimaryVideoTrack();
          if (!vTrack || !(await vTrack.canDecode())) {
            throw new Error("background video track is not decodable");
          }
          const natW = (await vTrack.getDisplayWidth()) || background.width || width;
          const natH = (await vTrack.getDisplayHeight()) || background.height || height;
          const firstTs = await vTrack.getFirstTimestamp();
          const endTs = await vTrack.computeDuration();
          const loopDur = Math.max(0, endTs - firstTs);
          if (loopDur <= 0) throw new Error("background video reports zero duration");
          throwIfAborted();

          const { cacheSize, count } = planBgCache(natW, natH, loopDur);
          const timestamps: number[] = [];
          for (let i = 0; i < count; i++) {
            timestamps.push(Math.min(endTs - 1e-3, firstTs + i / FPS));
          }

          const sink = new CanvasSink(vTrack, {
            width: cacheSize.width,
            height: cacheSize.height,
            fit: "fill", // cacheSize already preserves aspect → no distortion
          });
          // Publish before filling so an abort mid-decode leaves the partial
          // bitmaps reachable for the catch block to close().
          const frames: ImageBitmap[] = [];
          framesBitmaps = frames;
          let produced = 0;
          for await (const wrapped of sink.canvasesAtTimestamps(timestamps)) {
            throwIfAborted();
            produced++;
            if (wrapped) frames.push(await createImageBitmap(wrapped.canvas));
            if (produced % 4 === 0) {
              onProgress({ stage: "preparing", progress: 0.15 + 0.45 * (produced / count) });
            }
          }
          if (frames.length === 0) throw new Error("background decode produced no frames");
          // Frames were sampled at the output FPS, so the worker advances one
          // background frame per output frame (perfectly smooth) and loops the
          // cached segment every frames.length / FPS seconds.
          framesFps = FPS;
        } finally {
          // Free the input + its internal VideoDecoder (closes GPU resources).
          // The captured ImageBitmaps are independent copies, so this is safe.
          media.dispose();
        }
      } catch (fastErr) {
        // Never swallow an abort into the (slow) fallback.
        throwIfAborted();
        console.warn("[export] Fast background decode unavailable; using seek fallback.", fastErr);
        if (framesBitmaps) {
          for (const b of framesBitmaps) {
            try {
              b.close();
            } catch {
              /* ignore */
            }
          }
        }
        framesBitmaps = null;
        framesFps = 0;

        // ── Fallback: seek the <video> element frame-by-frame ──
        bgVideo = await createBackgroundVideo(url);
        throwIfAborted();
        const bgDuration = bgVideo.duration || 0;
        const natW = bgVideo.videoWidth || background.width || width;
        const natH = bgVideo.videoHeight || background.height || height;
        if (bgDuration > 0) {
          const { cacheSize, count } = planBgCache(natW, natH, bgDuration);
          const frames: ImageBitmap[] = [];
          framesBitmaps = frames;
          for (let i = 0; i < count; i++) {
            throwIfAborted();
            await seekVideo(bgVideo, Math.min(bgDuration - 1e-3, i / FPS));
            frames.push(
              await createImageBitmap(bgVideo, {
                resizeWidth: cacheSize.width,
                resizeHeight: cacheSize.height,
                resizeQuality: "medium",
              }),
            );
            if (i % 4 === 0) {
              onProgress({ stage: "preparing", progress: 0.15 + 0.45 * (i / count) });
            }
          }
          framesFps = FPS;
        } else {
          // Zero-duration source: snapshot one frame as a static background.
          await seekVideo(bgVideo, 0);
          const sc = new OffscreenCanvas(width, height);
          const sctx = sc.getContext("2d", { alpha: false });
          if (!sctx) throw new Error("Unable to acquire OffscreenCanvas 2D context");
          drawBackground(sctx, width, height, {
            background: bgVideo,
            backgroundSize: { width: natW, height: natH },
            overlayOpacity: config.overlayOpacity,
          });
          staticBitmap = sc.transferToImageBitmap();
        }
      }
    } else {
      // Image or no background: composite base + cover + overlay once.
      let drawable: CanvasImageSource | null = null;
      let backgroundSize: { width: number; height: number } | null = null;
      if (background) {
        const url = resolveBackgroundUrl(background);
        const img = await loadBackgroundImage(url);
        drawable = img;
        backgroundSize = {
          width: img.naturalWidth || background.width,
          height: img.naturalHeight || background.height,
        };
      }
      const sc = new OffscreenCanvas(width, height);
      const sctx = sc.getContext("2d", { alpha: false });
      if (!sctx) throw new Error("Unable to acquire OffscreenCanvas 2D context");
      drawBackground(sctx, width, height, {
        background: drawable,
        backgroundSize,
        overlayOpacity: config.overlayOpacity,
      });
      staticBitmap = sc.transferToImageBitmap();
    }
    throwIfAborted();
    onProgress({ stage: "preparing", progress: 0.6 });

    // ── Audio decode + assemble + AAC probe ─────────────────────────────────
    const pcm = await prepareExportPcm(input, signal);
    throwIfAborted();
    const sampleRate = pcm.sampleRate;
    const numChannels = pcm.numChannels;
    const totalAudioFrames = pcm.totalFrames;

    let audioPayload: WorkerAudioPayload | null = null;
    if (totalAudioFrames > 0) {
      let aacOk = false;
      try {
        const aac = await AudioEncoder.isConfigSupported({
          codec: "mp4a.40.2",
          sampleRate,
          numberOfChannels: numChannels,
          bitrate: AUDIO_BITRATE,
        });
        aacOk = !!aac.supported;
      } catch {
        aacOk = false;
      }
      if (!aacOk) throw new WebCodecsUnsupportedError("No supported AAC encoder configuration");

      audioPayload = {
        sampleRate,
        numChannels,
        channelData: pcm.channelData,
        totalAudioFrames,
      };
    }
    onProgress({ stage: "preparing", progress: 0.85 });

    // ── Main-thread text-layer renderer (document.fonts lives here) ─────────
    const textCanvas = new OffscreenCanvas(width, height);
    const tctx = textCanvas.getContext("2d");
    if (!tctx) throw new Error("Unable to acquire OffscreenCanvas 2D text context");
    const renderTextBitmap = (state: TextState): ImageBitmap => {
      tctx.clearRect(0, 0, width, height);
      drawTextLayer(tctx, width, height, { config, content: verses[state.index] ?? verses[0], state });
      return textCanvas.transferToImageBitmap();
    };

    onProgress({ stage: "preparing", progress: 1 });

    // ── Spawn + drive the encode worker ─────────────────────────────────────
    // Catch an abort that fired during the async prep above (e.g. the AAC probe)
    // before we commit to spawning a worker at all.
    throwIfAborted();
    const worker = new Worker(new URL("./webcodecs-worker.ts", import.meta.url), {
      type: "module",
    });

    try {
      const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        let settled = false;
        const onAbort = () => {
          if (settled) return;
          settled = true;
          cleanup();
          worker.terminate();
          reject(new ExportAbortError());
        };
        const cleanup = () => {
          signal?.removeEventListener("abort", onAbort);
          worker.onmessage = null;
          worker.onerror = null;
        };
        // If the signal is *already* aborted, addEventListener won't fire (the
        // event was dispatched before we subscribed), so reject synchronously.
        if (signal?.aborted) {
          settled = true;
          worker.terminate();
          reject(new ExportAbortError());
          return;
        }
        signal?.addEventListener("abort", onAbort, { once: true });

        worker.onmessage = (e: MessageEvent) => {
          const msg = e.data as WorkerToHost;
          switch (msg.type) {
            case "progress":
              onProgress({ stage: msg.stage, progress: msg.progress });
              break;
            case "needText": {
              let bmp: ImageBitmap;
              try {
                bmp = renderTextBitmap(msg.state);
              } catch {
                // Never deadlock the worker: hand back a blank layer on failure.
                tctx.clearRect(0, 0, width, height);
                bmp = textCanvas.transferToImageBitmap();
              }
              worker.postMessage({ type: "text", bitmap: bmp }, [bmp]);
              break;
            }
            case "needFrame": {
              const frames = syncedFrames;
              void (async () => {
                let bitmap: ImageBitmap | null = null;
                try {
                  bitmap = frames ? await frames.next() : null;
                } catch (err) {
                  // Never deadlock the worker: it keeps the last frame on null.
                  console.warn("[export] Synced background frame failed", err);
                }
                worker.postMessage(
                  { type: "frame", frame: msg.frame, bitmap },
                  bitmap ? [bitmap] : [],
                );
              })();
              break;
            }
            case "done":
              if (settled) return;
              settled = true;
              cleanup();
              resolve(msg.buffer);
              break;
            case "error":
              if (settled) return;
              settled = true;
              cleanup();
              reject(
                msg.unsupported
                  ? new WebCodecsUnsupportedError(msg.message)
                  : new Error(msg.message),
              );
              break;
          }
        };
        worker.onerror = (event: ErrorEvent) => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error(event.message || "Export worker crashed"));
        };

        const transfers: Transferable[] = [];
        if (staticBitmap) transfers.push(staticBitmap);
        if (framesBitmaps) transfers.push(...framesBitmaps);
        if (audioPayload) {
          for (const ch of audioPayload.channelData) transfers.push(ch.buffer);
        }

        const bg: WorkerBackground = staticBitmap
          ? { kind: "static", bitmap: staticBitmap }
          : syncedFrames
            ? { kind: "stream" }
            : { kind: "frames", frames: framesBitmaps!, fps: framesFps };

        const initMsg: WorkerInitMessage = {
          type: "init",
          width,
          height,
          fps: FPS,
          frameDurUs: FRAME_DUR_US,
          keyframeInterval: KEYFRAME_INTERVAL,
          bitrate,
          videoCodec,
          overlayOpacity: config.overlayOpacity,
          backgroundSwitches: backgroundSwitches(backgroundRuns ?? []),
          timeline,
          totalFrames,
          audio: audioPayload,
          background: bg,
        };
        // Past this point the bitmaps/buffers belong to the worker.
        transferred = true;
        worker.postMessage(initMsg, transfers);
      });

      return new Blob([buffer], { type: "video/mp4" });
    } finally {
      worker.terminate();
    }
  } catch (err) {
    // If we threw before handing the bitmaps to the worker, close them here.
    if (!transferred) {
      try {
        staticBitmap?.close();
      } catch {
        /* ignore */
      }
      if (framesBitmaps) {
        for (const b of framesBitmaps) {
          try {
            b.close();
          } catch {
            /* ignore */
          }
        }
      }
    }
    throw err;
  } finally {
    bgVideo?.removeAttribute("src");
    syncedFrames?.dispose();
  }
}
