import type { BackgroundAsset } from "@/lib/types";
import { cn } from "@/lib/utils";

/** A still of a background. Uploaded videos without one show their first frame. */
export function BackgroundThumb({ background, className }: { background: BackgroundAsset; className?: string }) {
  const classes = cn("pointer-events-none object-cover", className);
  if (background.type === "video" && background.previewImage === background.url) {
    return <video src={background.url} muted preload="metadata" className={classes} />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={background.previewImage} alt="" draggable={false} className={classes} />;
}
