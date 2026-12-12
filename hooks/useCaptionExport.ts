"use client";

import { useEffect, useRef, useState } from "react";
import { createVideoFiles, downloadVideo } from "@/lib/batch/video-files";
import type { CaptionTrack } from "@/lib/publish/captions";
import { exportCaptionImages, exportCaptionMovie } from "@/lib/render/caption-export";
import type { ExportInput } from "@/lib/render/exporter";

export type CaptionFormat = "mov" | "zip";

export interface UseCaptionExport {
  /** The file being made, if any. */
  making: CaptionFormat | null;
  /** 0..1 */
  progress: number;
  error: string | null;
  start: (format: CaptionFormat, input: ExportInput, tracks: CaptionTrack[]) => Promise<void>;
  cancel: () => void;
}

/** "Al-Fatihah.mp4" becomes "Al-Fatihah-captions.mov". */
export function captionFileName(videoName: string | undefined, extension: string): string {
  return `${(videoName ?? "recitation.mp4").replace(/\.mp4$/, "")}-captions.${extension}`;
}

/** Makes a project's text as a file of its own, and downloads it. */
export function useCaptionExport(): UseCaptionExport {
  const [making, setMaking] = useState<CaptionFormat | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function start(format: CaptionFormat, input: ExportInput, tracks: CaptionTrack[]) {
    const controller = new AbortController();
    const { signal } = controller;
    const options = { signal, onProgress: setProgress };
    const files = createVideoFiles();
    abortRef.current = controller;
    setMaking(format);
    setProgress(0);
    setError(null);
    try {
      const file =
        format === "mov" ? await exportCaptionMovie(input, files, options) : await exportCaptionImages(input, tracks, options);
      if (!signal.aborted) downloadVideo(file, captionFileName(input.fileName, format));
    } catch (err) {
      if (!signal.aborted) setError(err instanceof Error ? err.message : "Making the captions failed. Try again.");
    } finally {
      if (format === "mov") files.clear();
      setMaking(null);
    }
  }

  return { making, progress, error, start, cancel: () => abortRef.current?.abort() };
}
