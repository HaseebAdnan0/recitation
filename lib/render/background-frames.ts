// Frames of a video with several backgrounds, one per output frame in order.
// Each is decoded as it's needed, so memory stays at a few frames.

import { recitationPositionAtSceneMs, type CompiledTimeline } from "@/lib/render/audio-fades";
import type { BackgroundRun } from "@/lib/render/backgrounds";
import { drawBackground } from "@/lib/render/draw";
import { fitWithin } from "@/lib/render/export-shared";
import { loadBackgroundImage, localMediaFor, resolveBackgroundUrl, syncedVideoTime } from "@/lib/render/media";
import type { SyncedFrames } from "@/lib/render/synced-frames";
import type { BackgroundAsset } from "@/lib/types";

interface Options {
  fps: number;
  frameCount: number;
  /** Size of the output video. */
  width: number;
  height: number;
  /** Longest edge of decoded video frames. */
  maxVideoEdge: number;
  timeline: CompiledTimeline;
  signal?: AbortSignal;
}

/** Videos downloaded so far, by URL, since looping uses them again. */
type VideoBlobs = Map<string, Blob>;

/** Null means the previous frame stays. */
type Frames = AsyncGenerator<ImageBitmap | null, void>;

/** Last moment of a video to ask a frame for, short of its end. */
const END_MARGIN_SEC = 1e-3;

export function openBackgroundFrames(runs: BackgroundRun[], options: Options): SyncedFrames {
  const frames = allFrames(runs, options);
  return {
    next: async () => (await frames.next()).value ?? null,
    dispose: () => void frames.return(),
  };
}

async function* allFrames(runs: BackgroundRun[], options: Options): Frames {
  const blobs: VideoBlobs = new Map();
  let first = 0;
  for (const [i, run] of runs.entries()) {
    const isLast = i === runs.length - 1;
    const end = isLast ? options.frameCount : Math.round((run.endMs / 1000) * options.fps);
    let made = 0;
    try {
      for await (const frame of runFrames(run.background, first, end - first, options, blobs)) {
        yield frame;
        made++;
      }
    } catch (err) {
      if (options.signal?.aborted) throw err;
      console.warn("[export] A background could not be read, so the one before it stays.", err);
    }
    for (; made < end - first; made++) yield null;
    first = Math.max(first, end);
  }
}

async function* runFrames(
  background: BackgroundAsset | null,
  first: number,
  count: number,
  options: Options,
  blobs: VideoBlobs,
): Frames {
  if (count <= 0) return;
  if (background?.type === "video") yield* videoFrames(background, first, count, options, blobs);
  else yield background ? await photoFrame(background, options) : emptyFrame(options);
}

function emptyFrame({ width, height }: Options): ImageBitmap {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d");
  if (ctx) drawBackground(ctx, width, height, { background: null, backgroundSize: null, overlayOpacity: 0 });
  return canvas.transferToImageBitmap();
}

async function photoFrame(background: BackgroundAsset, { width, height }: Options): Promise<ImageBitmap> {
  const image = await loadBackgroundImage(resolveBackgroundUrl(background));
  const shortEdge = Math.min(image.naturalWidth, image.naturalHeight);
  const longEdge = Math.max(image.naturalWidth, image.naturalHeight);
  // Large enough to cover the output whichever way round the photo is.
  const maxEdge = Math.ceil((Math.max(width, height) * longEdge) / Math.max(1, shortEdge));
  const size = fitWithin(image.naturalWidth, image.naturalHeight, maxEdge);
  return createImageBitmap(image, { resizeWidth: size.width, resizeHeight: size.height, resizeQuality: "high" });
}

async function* videoFrames(
  background: BackgroundAsset,
  first: number,
  count: number,
  options: Options,
  blobs: VideoBlobs,
): Frames {
  const { fps, maxVideoEdge, timeline, signal } = options;
  const { Input, ALL_FORMATS, BlobSource, CanvasSink } = await import("mediabunny");
  const url = resolveBackgroundUrl(background);
  const blob = localMediaFor(url) ?? blobs.get(url) ?? (await (await fetch(url, { signal })).blob());
  blobs.set(url, blob);
  const media = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) });
  try {
    const track = await media.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw new Error("This browser does not decode the background video.");
    const size = fitWithin(await track.getDisplayWidth(), await track.getDisplayHeight(), maxVideoEdge);
    const sink = new CanvasSink(track, { width: size.width, height: size.height, fit: "fill" });
    const startSec = await track.getFirstTimestamp();
    const endSec = await track.computeDuration();

    const isSynced = background.syncOffsetSec !== undefined;
    const perLoop = isSynced ? count : Math.max(1, Math.floor((endSec - startSec) * fps));
    const timeOf = (frame: number) => {
      if (!isSynced) return startSec + (frame % perLoop) / fps;
      const position = recitationPositionAtSceneMs(timeline, ((first + frame) / fps) * 1000);
      return syncedVideoTime(background, (position?.sourceMs ?? 0) / 1000) ?? startSec;
    };

    for (let from = 0; from < count; from += perLoop) {
      const loopFrames = Math.min(perLoop, count - from);
      const times = Array.from({ length: loopFrames }, (_, i) => Math.min(endSec - END_MARGIN_SEC, timeOf(from + i)));
      for await (const decoded of sink.canvasesAtTimestamps(times)) {
        yield decoded ? await createImageBitmap(decoded.canvas) : null;
      }
    }
  } finally {
    media.dispose();
  }
}
