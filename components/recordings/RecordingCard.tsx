import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Modal";
import { recordingHeading, recordingOccasion } from "@/lib/recordings/labels";
import { studioLimit } from "@/lib/recordings/open-in-studio";
import { KIND_LABELS, RECORDING_RECITERS, type Recording, type RecordingLike } from "@/lib/recordings/types";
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
  const details = [RECORDING_RECITERS[recording.reciter], recordingOccasion(recording)];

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
          <div className="mt-0.5 text-xs text-muted">{details.filter(Boolean).join(", ")}</div>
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
          {like && (
            <button
              type="button"
              onClick={onToggleLike}
              aria-pressed={like.mine}
              aria-label={`Like ${heading}`}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs tabular-nums transition-colors",
                like.mine
                  ? "border-emerald/60 bg-emerald/10 text-emerald"
                  : "border-border text-muted hover:border-border-strong hover:text-fg",
              )}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill={like.mine ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden
              >
                <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.2l8.8-8.8a5.5 5.5 0 0 0 0-7.8z" />
              </svg>
              {like.count}
            </button>
          )}
        </div>
      </div>
    </li>
  );
}
