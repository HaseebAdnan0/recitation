/** YouTube's thumbnail limit is 2 MB; it shows them at up to 1280×720. */
const THUMBNAIL_MAX_BYTES = 2 * 1024 * 1024;
const THUMBNAIL_MAX_WIDTH = 1280;
const JPEG_QUALITIES = [0.92, 0.85, 0.75, 0.6];

function loadVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "auto";
    video.onloadeddata = () => resolve(video);
    video.onerror = () => reject(new Error("Could not read the video for a thumbnail."));
    video.src = url;
  });
}

function seek(video: HTMLVideoElement, seconds: number): Promise<void> {
  return new Promise((resolve) => {
    video.onseeked = () => resolve();
    video.currentTime = Math.min(seconds, Math.max(0, video.duration - 0.05));
  });
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/** A JPEG of the video at this moment, small enough for YouTube. */
export async function captureThumbnail(file: Blob, seconds: number): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const video = await loadVideo(url);
    await seek(video, seconds);
    const scale = Math.min(1, THUMBNAIL_MAX_WIDTH / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    for (const quality of JPEG_QUALITIES) {
      const blob = await toJpeg(canvas, quality);
      if (blob && blob.size <= THUMBNAIL_MAX_BYTES) return blob;
    }
    throw new Error("The thumbnail came out too large. Pick another moment.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function thumbnailProblem(image: File): string | null {
  if (!["image/jpeg", "image/png"].includes(image.type)) return "Use a JPG or PNG thumbnail.";
  if (image.size > THUMBNAIL_MAX_BYTES) return "Thumbnails must be under 2 MB.";
  return null;
}
