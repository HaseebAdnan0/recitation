// ─────────────────────────────────────────────────────────────────────────
// Frames of a synced background video, decoded one output frame at a time in
// presentation order (mediabunny / WebCodecs). A looping background can be
// cached whole, but a synced one is as long as the clip, so its frames are
// streamed instead: memory stays at a few frames however long the clip is.
// ─────────────────────────────────────────────────────────────────────────

import { fitWithin } from "@/lib/render/export-shared";
import { localMediaFor } from "@/lib/render/media";

export interface SyncedFrames {
  /** The next output frame, or null when the video has no frame there. */
  next(): Promise<ImageBitmap | null>;
  dispose(): void;
}

/**
 * Open `url` for frames at `startSec`, `startSec + 1/fps`, … (`frameCount`
 * of them), downscaled so the longest edge is at most `maxEdge`.
 */
export async function openSyncedFrames(
  url: string,
  options: {
    startSec: number;
    fps: number;
    frameCount: number;
    maxEdge: number;
    /** Optional per-frame source timestamp (seconds), for multi-clip timelines. */
    timestampAtFrame?: (frameIndex: number) => number;
    signal?: AbortSignal;
  },
): Promise<SyncedFrames> {
  const { Input, ALL_FORMATS, BlobSource, CanvasSink } = await import("mediabunny");
  const blob = localMediaFor(url) ?? (await (await fetch(url, { signal: options.signal })).blob());
  const media = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) });
  const track = await media.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) {
    media.dispose();
    throw new Error("This browser does not decode the background video format. Pick another background.");
  }
  const size = fitWithin(await track.getDisplayWidth(), await track.getDisplayHeight(), options.maxEdge);
  const sink = new CanvasSink(track, { width: size.width, height: size.height, fit: "fill" });

  function* timestamps() {
    for (let i = 0; i < options.frameCount; i++) {
      yield options.timestampAtFrame ? options.timestampAtFrame(i) : options.startSec + i / options.fps;
    }
  }
  const frames = sink.canvasesAtTimestamps(timestamps());

  return {
    async next() {
      const result = await frames.next();
      if (result.done || !result.value) return null;
      return createImageBitmap(result.value.canvas);
    },
    dispose() {
      void frames.return(undefined);
      media.dispose();
    },
  };
}
