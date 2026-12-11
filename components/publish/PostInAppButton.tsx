"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  // The download starts from the click; revoking at once can cancel it in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Copies the caption and hands the video to the Instagram app through the share menu,
 * or downloads it where browsers cannot share files. Needs no connected account.
 */
export function PostInAppButton({
  file,
  caption,
  onStatus,
}: {
  file: File;
  caption: string;
  onStatus: (message: string | null) => void;
}) {
  const [sharing, setSharing] = useState(false);

  async function postInApp() {
    onStatus(null);
    setSharing(true);
    const copied = await navigator.clipboard.writeText(caption).then(
      () => true,
      () => false,
    );
    // Desktop share menus don't offer the Instagram app, so only phones share.
    const onPhone = window.matchMedia("(pointer: coarse)").matches;
    const canShareFile = onPhone && (navigator.canShare?.({ files: [file] }) ?? false);
    try {
      if (canShareFile) await navigator.share({ files: [file] });
      else downloadFile(file);
      const next = canShareFile ? "Pick Instagram, then Reel." : "Upload the downloaded video in Instagram.";
      onStatus(copied ? `Caption copied. ${next} Paste the caption there.` : next);
    } catch (err) {
      const dismissed = err instanceof DOMException && err.name === "AbortError";
      if (!dismissed) onStatus("Sharing failed. Download the video and post it from the Instagram app.");
    } finally {
      setSharing(false);
    }
  }

  return (
    <Button type="button" variant="secondary" onClick={postInApp} disabled={sharing}>
      Post in app
    </Button>
  );
}
