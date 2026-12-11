import Link from "next/link";
import { LikeButton } from "@/components/recordings/LikeButton";
import { Button } from "@/components/ui/Button";
import { ShareLink } from "@/components/ui/ShareLink";
import { Spinner } from "@/components/ui/Modal";
import { recordingHeading, recordingOccasion, sourceTitle } from "@/lib/recordings/labels";
import { studioLimit } from "@/lib/recordings/open-in-studio";
import { KIND_LABELS, RECORDING_RECITERS, reciterPath, type Recording, type RecordingLike } from "@/lib/recordings/types";
import { cn } from "@/lib/utils";

export function RecordingCard({
  recording,
  like,
  playing,
  studioStatus,
  studioBusy,
  onTogglePlay,
  onToggleLike,
  onOpen,
}: {
  recording: Recording;
  /** Null when likes are unavailable. */
  like: RecordingLike | null;
  playing: boolean;
  /** Progress message while this recording is being prepared for the Studio. */
  studioStatus: string | null;
  studioBusy: boolean;
  onTogglePlay: () => void;
  onToggleLike: () => void;
  onOpen: () => void;
}) {
  const heading = recordingHeading(recording);
  const limit = studioLimit(recording);
  const occasion = recordingOccasion(recording);

  return (
    <li
      className={cn(
        "flex flex-col justify-between gap-4 rounded-2xl border bg-surface-2 p-5",
        playing ? "border-emerald/50" : "border-border",
      )}
    >
      <div className="flex items-start gap-4">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={`${playing ? "Pause" : "Play"} ${heading}`}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-emerald/40 bg-emerald/10 text-emerald transition-colors hover:bg-emerald/20"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d={playing ? "M6 5h4v14H6zM14 5h4v14h-4z" : "M8 5v14l11-7z"} />
          </svg>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Link
              href={reciterPath(recording.reciter)}
              className="min-w-0 text-base font-semibold leading-snug text-gold underline-offset-2 hover:underline"
            >
              {RECORDING_RECITERS[recording.reciter]}
            </Link>
            <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-xs text-muted">
              {KIND_LABELS[recording.kind]}
            </span>
          </div>
          <div className="mt-1 line-clamp-2 text-base font-medium text-fg">{heading}</div>
          {occasion && <div className="mt-0.5 text-sm text-muted">{occasion}</div>}
          {recording.title !== heading && (
            <p dir="auto" title={recording.title} className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">
              {sourceTitle(recording.title)}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {limit === null ? (
          <Button size="sm" variant="secondary" onClick={onOpen} disabled={studioBusy}>
            {studioStatus ? (
              <>
                <Spinner className="h-4 w-4" /> {studioStatus}
              </>
            ) : (
              "Open in Studio"
            )}
          </Button>
        ) : (
          <span className="text-xs text-faint">{limit}</span>
        )}
        <div className="flex items-center gap-3">
          <a
            href={recording.pageUrl}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-faint transition-colors hover:text-fg"
          >
            Source
          </a>
          <ShareLink title={heading} path={() => `/?${new URLSearchParams({ recording: recording.id })}#library`} />
          {like && <LikeButton like={like} name={heading} onToggle={onToggleLike} />}
        </div>
      </div>
    </li>
  );
}
