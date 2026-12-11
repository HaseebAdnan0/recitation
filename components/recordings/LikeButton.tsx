import type { RecordingLike } from "@/lib/recordings/types";
import { cn } from "@/lib/utils";

export function LikeButton({ like, name, onToggle }: { like: RecordingLike; name: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={like.mine}
      aria-label={`Like ${name}`}
      className={cn(
        "flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs tabular-nums transition-colors",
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
  );
}
