"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Modal";
import { cutClipAudio } from "@/lib/clips/media";

const REVOKE_DELAY_MS = 10_000;

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

/** Shares a clip's audio: the share menu on a phone, a download elsewhere. */
export function ShareClipAudio({ file, clip }: { file: File; clip: { startMs: number; endMs: number } }) {
  const [status, setStatus] = useState<"idle" | "busy" | "failed">("idle");

  async function share() {
    setStatus("busy");
    try {
      const audio = new File([await cutClipAudio(file, clip.startMs, clip.endMs)], "clip.wav", { type: "audio/wav" });
      const onPhone = window.matchMedia("(pointer: coarse)").matches;
      if (onPhone && navigator.canShare?.({ files: [audio] })) await navigator.share({ files: [audio] });
      else download(audio);
      setStatus("idle");
    } catch (err) {
      const dismissed = err instanceof DOMException && err.name === "AbortError";
      setStatus(dismissed ? "idle" : "failed");
    }
  }

  return (
    <Button size="sm" variant="secondary" onClick={() => void share()} disabled={status === "busy"}>
      {status === "busy" && <Spinner />}
      {status === "failed" ? "Sharing failed. Try again" : "Share audio"}
    </Button>
  );
}
