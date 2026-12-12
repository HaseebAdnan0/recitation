"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { registerLocalMedia } from "@/lib/render/media";

export interface RecordingFile {
  file: File | null;
  /** Playable address of the file. */
  fileUrl: string | null;
  setFile: (file: File | null) => void;
  /** Keep the address working after this page closes, because the Studio now plays it. */
  handToStudio: () => void;
}

/** A recording picked on this page, and an address to play it from. */
export function useRecordingFile(): RecordingFile {
  const [recording, setRecording] = useState<{ file: File; url: string } | null>(null);
  const handedOffRef = useRef(false);
  const url = recording?.url ?? null;

  useEffect(() => {
    return () => {
      if (url && !handedOffRef.current) URL.revokeObjectURL(url);
    };
  }, [url]);

  const setFile = useCallback((file: File | null) => {
    handedOffRef.current = false;
    if (!file) {
      setRecording(null);
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    registerLocalMedia(nextUrl, file);
    setRecording({ file, url: nextUrl });
  }, []);

  const handToStudio = useCallback(() => {
    handedOffRef.current = true;
  }, []);

  return { file: recording?.file ?? null, fileUrl: url, setFile, handToStudio };
}
