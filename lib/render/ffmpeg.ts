/**
 * Lazy ffmpeg.wasm loader + WebM→MP4 transcoder.
 *
 * Uses the single-thread core (no SharedArrayBuffer / no cross-origin isolation
 * required), fetched from the unpkg CDN as blob URLs. The loaded instance is
 * cached so subsequent exports skip the ~30MB download.
 */

import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

/** Single-thread core matching @ffmpeg/ffmpeg's bundled CORE_VERSION. */
const CORE_VERSION = "0.12.9";
// Runtime CDN dependency: the ~30MB ffmpeg-core is fetched at export time.
// Override NEXT_PUBLIC_FFMPEG_CORE_BASE to self-host (e.g. behind your origin).
const CORE_BASE =
  process.env.NEXT_PUBLIC_FFMPEG_CORE_BASE ??
  `https://unpkg.com/@ffmpeg/core@${CORE_VERSION}/dist/umd`;

let ffmpegInstance: FFmpeg | null = null;
let loadPromise: Promise<FFmpeg> | null = null;

/** Lazily create + load (once) the ffmpeg.wasm instance. */
export async function getFfmpeg(): Promise<FFmpeg> {
  if (ffmpegInstance?.loaded) return ffmpegInstance;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    const ffmpeg = new FFmpeg();
    const [coreURL, wasmURL] = await Promise.all([
      toBlobURL(`${CORE_BASE}/ffmpeg-core.js`, "text/javascript"),
      toBlobURL(`${CORE_BASE}/ffmpeg-core.wasm`, "application/wasm"),
    ]);
    await ffmpeg.load({ coreURL, wasmURL });
    ffmpegInstance = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await loadPromise;
  } catch (err) {
    // Allow a retry on a later call if loading failed.
    loadPromise = null;
    throw err;
  }
}

/**
 * Transcode a recorded MediaRecorder blob (normally WebM) to MP4
 * (H.264 video + AAC audio).
 *
 * Why re-encode rather than just remux: MediaRecorder output has no top-level
 * duration and a variable frame rate. Re-encoding to a constant 30fps with
 * `-r 30` makes ffmpeg lay every frame on a fixed timebase, so the resulting
 * MP4 reports the correct duration and plays at the right speed in every player
 * (fixing the "46s plays as a laggy 8s" bug). `+faststart` moves the moov atom
 * to the front for instant playback.
 *
 * `onProgress` receives a 0..1 value derived from ffmpeg's progress events.
 */
export async function transcodeToMp4(
  recorded: Blob,
  onProgress?: (progress: number) => void,
): Promise<Blob> {
  const ffmpeg = await getFfmpeg();

  // ffmpeg probes the input by content, but give it a sensible extension.
  const inputName = recorded.type.includes("mp4") ? "input.mp4" : "input.webm";
  const outputName = "output.mp4";

  const onProgressEvent = ({ progress }: { progress: number }) => {
    if (onProgress) {
      // ffmpeg can briefly report >1 or <0 near boundaries; clamp.
      const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
      onProgress(p);
    }
  };

  ffmpeg.on("progress", onProgressEvent);
  try {
    await ffmpeg.writeFile(inputName, await fetchFile(recorded));
    await ffmpeg.exec([
      "-i",
      inputName,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-pix_fmt",
      "yuv420p",
      // Force constant 30fps so the output has a fixed timebase and correct
      // duration regardless of the source's variable capture rate.
      "-r",
      "30",
      "-movflags",
      "+faststart",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      outputName,
    ]);

    const data = await ffmpeg.readFile(outputName);
    // Cleanup the in-memory FS (best-effort).
    try {
      await ffmpeg.deleteFile(inputName);
      await ffmpeg.deleteFile(outputName);
    } catch {
      /* ignore */
    }

    const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
    // Copy into a fresh ArrayBuffer to satisfy BlobPart typing across TS libs.
    const buffer = new Uint8Array(bytes.byteLength);
    buffer.set(bytes);
    onProgress?.(1);
    return new Blob([buffer], { type: "video/mp4" });
  } finally {
    ffmpeg.off("progress", onProgressEvent);
  }
}
