"use client";

import type { VideoFiles } from "@/lib/batch/video-files";
import { toSrt, type CaptionTrack } from "@/lib/publish/captions";
import { captionRuns, captionScene, captionScreens, drawCaption, type CaptionScene } from "@/lib/render/caption-layer";
import { ensureFontsReady } from "@/lib/render/draw";
import { CANVAS_UNAVAILABLE_MESSAGE } from "@/lib/render/export-shared";
import { FPS } from "@/lib/render/h264";
import { openProresEncoder, writeProresMovie } from "@/lib/render/prores";
import { resolveExportDimensions } from "@/lib/utils";
import { zipFiles, type ZipEntry } from "@/lib/zip";

interface Options {
  onProgress: (fraction: number) => void;
  signal: AbortSignal;
}

/** Pictures held at once while making a movie. */
const BATCH_BYTES = 64 * 1024 * 1024;
const BYTES_PER_PIXEL = 4;
const IMAGE_NAME_DIGITS = 3;

async function captionCanvas({ config, verses }: CaptionScene): Promise<CanvasRenderingContext2D> {
  await ensureFontsReady(verses);
  const canvas = document.createElement("canvas");
  Object.assign(canvas, resolveExportDimensions(config.aspectRatio, config.resolution));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error(CANVAS_UNAVAILABLE_MESSAGE);
  return ctx;
}

async function pngOf(canvas: HTMLCanvasElement): Promise<Uint8Array<ArrayBuffer>> {
  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!png) throw new Error(CANVAS_UNAVAILABLE_MESSAGE);
  return new Uint8Array(await png.arrayBuffer());
}

/** A ZIP with a transparent picture of each screen, when each one shows, and the subtitles. */
export async function exportCaptionImages(
  input: CaptionScene,
  tracks: CaptionTrack[],
  { onProgress, signal }: Options,
): Promise<Blob> {
  const scene = captionScene(input);
  const screens = captionScreens(scene.timeline);
  const ctx = await captionCanvas(scene);
  const digits = Math.max(IMAGE_NAME_DIGITS, String(screens.length).length);
  const images: ZipEntry[] = [];
  const times: string[] = ["file,start_seconds,end_seconds"];
  for (const [i, { index, startMs, endMs }] of screens.entries()) {
    signal.throwIfAborted();
    drawCaption(ctx, scene, { index, word: null, opacity: 1 });
    const name = `${String(i + 1).padStart(digits, "0")}.png`;
    images.push({ name, data: await pngOf(ctx.canvas) });
    times.push([name, (startMs / 1000).toFixed(3), (endMs / 1000).toFixed(3)].join(","));
    onProgress((i + 1) / screens.length);
  }
  const text = new TextEncoder();
  return zipFiles([
    ...images,
    { name: "times.csv", data: text.encode(`${times.join("\n")}\n`) },
    ...tracks.map(({ language, cues }) => ({ name: `${language}.srt`, data: text.encode(toSrt(cues)) })),
  ]);
}

/** A ProRes 4444 movie of the text with its fades and highlights, over transparency. */
export async function exportCaptionMovie(input: CaptionScene, files: VideoFiles, { onProgress, signal }: Options): Promise<Blob> {
  const scene = captionScene(input);
  const runs = captionRuns(scene.timeline, FPS);
  const ctx = await captionCanvas(scene);
  const { width, height } = ctx.canvas;
  const batchSize = Math.max(1, Math.floor(BATCH_BYTES / (width * height * BYTES_PER_PIXEL)));
  const encoder = await openProresEncoder(width, height);

  async function* encodedRuns() {
    for (let from = 0; from < runs.length; from += batchSize) {
      signal.throwIfAborted();
      const batch = runs.slice(from, from + batchSize);
      const pictures = batch.map(({ state }) => {
        drawCaption(ctx, scene, state);
        return ctx.getImageData(0, 0, width, height).data;
      });
      const frames = await encoder.encode(pictures);
      for (const [i, { frames: repeats }] of batch.entries()) yield { data: frames[i], repeats };
      onProgress(Math.min(1, (from + batchSize) / runs.length));
    }
  }

  const file = await files.create("captions.mov");
  await writeProresMovie(await file.createWritable(), encodedRuns(), { width, height, fps: FPS });
  return file.getFile();
}
