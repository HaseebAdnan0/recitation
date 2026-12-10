"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

/** Opens the device share menu with the video attached. Hidden where browsers lack file sharing. */
export function ShareButton({ file, onError }: { file: File; onError: (message: string | null) => void }) {
  const [sharing, setSharing] = useState(false);
  if (!navigator.canShare?.({ files: [file] })) return null;

  async function share() {
    onError(null);
    setSharing(true);
    try {
      await navigator.share({ files: [file] });
    } catch (err) {
      const dismissed = err instanceof DOMException && err.name === "AbortError";
      if (!dismissed) onError("Sharing failed. Download the video and share the file.");
    } finally {
      setSharing(false);
    }
  }

  return (
    <Button variant="secondary" onClick={share} disabled={sharing}>
      Share
    </Button>
  );
}
