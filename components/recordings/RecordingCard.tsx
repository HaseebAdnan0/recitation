import Link from "next/link";
import { LikeButton } from "@/components/recordings/LikeButton";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Modal";
import { recordingHeading, recordingOccasion } from "@/lib/recordings/labels";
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
        "flex flex-col justify-between gap-3 rounded-2xl border bg-surface-2 p-4",
        playing ? "border-emerald/50" : "border-border",
      )}
    >
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={`${playing ? "Pause" : "Play"} ${heading}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-emerald/40 bg-emerald/10 text-emerald transition-colors hover:bg-emerald/20"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d={playing ? "M6 5h4v14H6zM14 5h4v14h-4z" : "M8 5v14l11-7z"} />
          </svg>
        </button>
        <div className="min-w-0 flex-1">
          <div className="text-xs text-gold">{KIND_LABELS[recording.kind]}</div>
          <div className="truncate text-sm font-medium text-fg">{heading}</div>
          <div className="mt-0.5 text-xs text-muted">
            <Link href={reciterPath(recording.reciter)} className="underline-offset-2 hover:text-fg hover:underline">
              {RECORDING_RECITERS[recording.reciter]}
            </Link>
            {occasion && `, ${occasion}`}
          </div>
          {recording.title !== heading && (
            <p dir="auto" title={recording.title} className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">
              {recording.title}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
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
          {like && <LikeButton like={like} name={heading} onToggle={onToggleLike} />}
        </div>
      </div>
    </li>
  );
}
