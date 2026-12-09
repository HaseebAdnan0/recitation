"use client"; // Error boundaries must be Client Components.

import { useEffect } from "react";

export default function Error({
  error,
  // Next 16.2+ prefers `unstable_retry` (re-fetches and re-renders the segment)
  // over the older `reset` (which only re-renders without re-fetching).
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    // Surface the error for debugging (replace with a reporter if desired).
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6 px-6 text-center">
      <div className="space-y-2">
        <p className="label-eyebrow text-gold">Error</p>
        <h1 className="font-display text-3xl italic text-fg">
          The page failed to load
        </h1>
        <p className="mx-auto max-w-md text-sm text-muted">
          Select Try again. If the error repeats, reload the browser tab.
        </p>
        {error.digest && (
          <p className="text-xs text-faint">Error ID: {error.digest}</p>
        )}
      </div>
      <button
        onClick={() => unstable_retry()}
        className="rounded-xl border border-emerald/40 bg-emerald/10 px-5 py-2.5 text-sm font-medium text-emerald transition-colors hover:border-emerald/70 hover:bg-emerald/20"
      >
        Try again
      </button>
    </div>
  );
}
