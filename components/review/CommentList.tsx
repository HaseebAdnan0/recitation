import type { ReviewComment } from "@/lib/review/types";
import { formatDuration } from "@/lib/utils";

/** Comments in the order of the video. With `onSeek`, their times are buttons. */
export function CommentList({ comments, onSeek }: { comments: ReviewComment[]; onSeek?: (ms: number) => void }) {
  if (comments.length === 0) return <p className="text-sm text-muted">No comments yet.</p>;
  return (
    <ul className="space-y-3">
      {comments.map(({ id, author, text, atMs }) => (
        <li key={id} className="text-sm">
          <div className="flex items-baseline gap-2">
            {onSeek ? (
              <button type="button" onClick={() => onSeek(atMs)} className="tabular-nums text-emerald hover:underline">
                {formatDuration(atMs)}
              </button>
            ) : (
              <span className="tabular-nums text-emerald">{formatDuration(atMs)}</span>
            )}
            <span className="min-w-0 truncate text-muted">{author}</span>
          </div>
          <p className="whitespace-pre-wrap break-words text-fg">{text}</p>
        </li>
      ))}
    </ul>
  );
}
