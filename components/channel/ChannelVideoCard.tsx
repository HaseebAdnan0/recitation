import { youtubeThumbnail, type ChannelVideo } from "@/lib/channel/types";
import { PLATFORM_NAMES } from "@/lib/content-plan/labels";
import { segmentLabel } from "@/lib/quran/segments";

/** A posted video, opening where it was posted. */
export function ChannelVideoCard({ video }: { video: ChannelVideo }) {
  const { url, title, passage, reciter, platform } = video;
  const thumbnail = youtubeThumbnail(url);
  const details = [passage && segmentLabel(passage), reciter].filter(Boolean).join(" · ");
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener"
      className="block overflow-hidden rounded-xl border border-border bg-surface outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-emerald/60"
    >
      <div className="flex aspect-video items-center justify-center bg-black text-sm text-muted">
        {thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbnail}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        ) : (
          PLATFORM_NAMES[platform]
        )}
      </div>
      <div className="space-y-1 p-3">
        <h2 className="line-clamp-2 break-words text-sm font-medium text-fg">{title}</h2>
        {details && <p className="truncate text-xs text-muted">{details}</p>}
        <p className="text-xs text-muted">{PLATFORM_NAMES[platform]}</p>
      </div>
    </a>
  );
}
