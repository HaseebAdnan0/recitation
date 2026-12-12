import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Modal";
import { passagesLabel, type HaramPrayer } from "@/lib/recordings/haramain/prayer";
import { studioLimit } from "@/lib/recordings/open-in-studio";
import { RECORDING_RECITERS } from "@/lib/recordings/types";
import { cn } from "@/lib/utils";

export function PrayerCard({
  prayer: { recording, passages },
  playing,
  studioStatus,
  studioBusy,
  onTogglePlay,
  onMakeVideo,
}: {
  prayer: HaramPrayer;
  playing: boolean;
  /** Progress message while this prayer is being prepared for the Studio. */
  studioStatus: string | null;
  studioBusy: boolean;
  onTogglePlay: () => void;
  onMakeVideo: () => void;
}) {
  return (
    <li
      className={cn(
        "flex items-center gap-4 rounded-2xl border bg-surface-2 p-4",
        playing ? "border-emerald/50" : "border-border",
      )}
    >
      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={`${playing ? "Pause" : "Play"} ${recording.title}`}
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-emerald/40 bg-emerald/10 text-emerald transition-colors hover:bg-emerald/20"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d={playing ? "M6 5h4v14H6zM14 5h4v14h-4z" : "M8 5v14l11-7z"} />
        </svg>
      </button>
      <div className="min-w-0 flex-1">
        <div className="text-base font-semibold leading-snug text-fg">{recording.title}</div>
        <div className="text-sm text-gold">{RECORDING_RECITERS[recording.reciter]}</div>
        {passages.length > 0 && <div className="text-sm text-muted">{passagesLabel(passages)}</div>}
      </div>
      {studioLimit(recording) === null && (
        <Button size="sm" variant="secondary" className="shrink-0" onClick={onMakeVideo} disabled={studioBusy}>
          {studioStatus ? (
            <>
              <Spinner className="h-4 w-4" /> {studioStatus}
            </>
          ) : (
            "Make video"
          )}
        </Button>
      )}
    </li>
  );
}
