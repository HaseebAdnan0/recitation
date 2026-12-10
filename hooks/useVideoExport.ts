"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  exportVideo,
  ExportAbortError,
  type ExportInput,
  type ExportStage,
} from "@/lib/render/exporter";

// Re-export so the Studio can import the type from "@/hooks/useVideoExport".
export type { ExportInput } from "@/lib/render/exporter";

export type ExportStatus =
  | "idle"
  | "preparing"
  | "rendering"
  | "encoding"
  | "done"
  | "error";

export interface UseVideoExport {
  status: ExportStatus;
  /** 0..1 within the current stage. */
  progress: number;
  /** Object URL of the finished MP4 (null until done). */
  resultUrl: string | null;
  /** The finished MP4 itself (null until done). */
  resultBlob: Blob | null;
  error: string | null;
  start: (input: ExportInput) => Promise<void>;
  cancel: () => void;
  reset: () => void;
}

export function useVideoExport(): UseVideoExport {
  const [status, setStatus] = useState<ExportStatus>("idle");
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const runningRef = useRef(false);

  const revokeResult = useCallback(() => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    runningRef.current = false;
    revokeResult();
    setResultUrl(null);
    setResultBlob(null);
    setStatus("idle");
    setProgress(0);
    setError(null);
  }, [revokeResult]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const start = useCallback(
    async (input: ExportInput) => {
      if (runningRef.current) return;
      runningRef.current = true;

      // Clear any previous result/error.
      abortRef.current?.abort();
      revokeResult();
      setResultUrl(null);
      setResultBlob(null);
      setError(null);
      setProgress(0);
      setStatus("preparing");

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const blob = await exportVideo(input, {
          signal: controller.signal,
          onProgress: ({ stage, progress: p }: { stage: ExportStage; progress: number }) => {
            setStatus(stage);
            setProgress(p);
          },
        });

        if (controller.signal.aborted) return;

        const url = URL.createObjectURL(blob);
        resultUrlRef.current = url;
        setResultUrl(url);
        setResultBlob(blob);
        setProgress(1);
        setStatus("done");
      } catch (err) {
        if (err instanceof ExportAbortError || controller.signal.aborted) {
          // Cancelled — return to idle without surfacing an error.
          setStatus("idle");
          setProgress(0);
          setError(null);
        } else {
          setError(err instanceof Error ? err.message : "Export failed. Export the video again.");
          setStatus("error");
        }
      } finally {
        runningRef.current = false;
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
    [revokeResult],
  );

  // Cleanup on unmount: abort any in-flight export + revoke object URLs.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      revokeResult();
    };
  }, [revokeResult]);

  return { status, progress, resultUrl, resultBlob, error, start, cancel, reset };
}
