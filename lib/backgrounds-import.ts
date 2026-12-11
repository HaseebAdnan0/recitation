import { videoPoster } from "@/lib/clips/media";
import { registerLocalMedia } from "@/lib/render/media";
import type { BackgroundAsset } from "@/lib/types";

/** A user's own photo or video as a background, or null when the file is neither. */
export async function importBackground(file: File): Promise<BackgroundAsset | null> {
  const isVideo = file.type.startsWith("video/");
  if (!isVideo && !file.type.startsWith("image/")) return null;
  const url = URL.createObjectURL(file);
  registerLocalMedia(url, file);
  const asset: BackgroundAsset = {
    id: `upload-${file.name}`,
    source: "upload",
    type: isVideo ? "video" : "photo",
    previewImage: url,
    url,
    width: 0,
    height: 0,
  };
  if (!isVideo) return asset;
  const [poster, durationSec] = await Promise.all([videoPoster(file, 0).catch(() => null), videoSeconds(url)]);
  return { ...asset, previewImage: poster?.dataUrl ?? url, durationSec };
}

function videoSeconds(url: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => resolve(Number.isFinite(video.duration) ? video.duration : undefined);
    video.onerror = () => resolve(undefined);
    video.src = url;
  });
}
