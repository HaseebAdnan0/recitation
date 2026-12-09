"use client";

import { useEffect, useRef, useState } from "react";
import type { VerseTiming } from "@/lib/types";
import { Eyebrow } from "@/components/ui/controls";
import { formatTimestamp } from "@/lib/utils";
import { TimestampInput } from "@/components/ui/TimestampInput";

const NUDGE_MS = 200;

interface ReviewAyah {
  number: number;
  verseKey: string;
  arabic: string;
  translation?: string;
}

/**
 * Lets the user fine-tune the AI-detected per-ayah boundaries against the
 * audio before continuing to the Studio. Timings are kept monotonic.
 */
export function MarkingReview({
  audioUrl,
  ayahs,
  timings,
  onChange,
}: {
  audioUrl: string;
  ayahs: ReviewAyah[];
  timings: VerseTiming[];
  onChange: (t: VerseTiming[]) => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [currentMs, setCurrentMs] = useState(0);
  /** Index of the ayah currently previewing (null when not segment-playing). */
  const [playingIndex, setPlayingIndex] = useState<number | null>(null);
  /** The active segment's stop boundary, read inside the (once-bound) listener. */
  const segmentRef = useRef<{ index: number; endMs: number } | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const clearSegment = () => {
      segmentRef.current = null;
      setPlayingIndex(null);
    };
    const onTime = () => {
      setCurrentMs(el.currentTime * 1000);
      // Auto-stop a per-ayah preview once it reaches that ayah's end boundary.
      const seg = segmentRef.current;
      if (seg && el.currentTime * 1000 >= seg.endMs) {
        el.pause();
        clearSegment();
      }
    };
    // A manual pause (native controls) or natural end clears the highlight too.
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("pause", clearSegment);
    el.addEventListener("ended", clearSegment);
    return () => {
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("pause", clearSegment);
      el.removeEventListener("ended", clearSegment);
    };
  }, []);

  /** Play (or stop) just one ayah, from its start boundary to its end boundary. */
  function toggleSegment(index: number) {
    const el = audioRef.current;
    if (!el) return;
    if (playingIndex === index) {
      el.pause(); // the "pause" listener clears segmentRef + playingIndex
      return;
    }
    const t = timings[index];
    if (!t) return;
    el.currentTime = t.startMs / 1000;
    setCurrentMs(t.startMs);
    segmentRef.current = { index, endMs: t.endMs };
    setPlayingIndex(index);
    void el.play().catch(() => {
      segmentRef.current = null;
      setPlayingIndex(null);
    });
  }

  /**
   * Apply a change to one boundary and re-clamp the whole list so that for
   * every i: start[i] < end[i] and end[i] <= start[i+1].
   */
  function update(index: number, field: "startMs" | "endMs", valueMs: number) {
    const next = timings.map((t) => ({ ...t }));
    next[index] = { ...next[index], [field]: Math.max(0, Math.round(valueMs)) };

    // Forward sweep: keep each segment valid + non-overlapping.
    for (let i = 0; i < next.length; i++) {
      const prevEnd = i > 0 ? next[i - 1].endMs : 0;
      // start cannot precede the previous ayah's end.
      next[i].startMs = Math.max(next[i].startMs, prevEnd);
      // end must stay after start.
      next[i].endMs = Math.max(next[i].endMs, next[i].startMs + 1);
    }
    onChange(next);
  }

  function nudge(index: number, field: "startMs" | "endMs", delta: number) {
    update(index, field, timings[index][field] + delta);
  }

  function setStartToCurrent(index: number) {
    update(index, "startMs", currentMs);
  }

  function seekTo(ms: number) {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = ms / 1000;
    setCurrentMs(ms);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-surface p-3">
        <audio ref={audioRef} src={audioUrl} controls className="w-full" />
        <div className="mt-2 text-xs text-faint">
          Playhead: {formatTimestamp(currentMs)}
        </div>
      </div>

      <div className="space-y-2">
        <Eyebrow>Review ayah boundaries</Eyebrow>
        <ul className="space-y-2">
          {ayahs.map((a, i) => {
            const t = timings[i];
            if (!t) return null;
            return (
              <li
                key={`${i}-${a.verseKey}`}
                className="rounded-2xl border border-border bg-surface-2 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleSegment(i)}
                        aria-label={
                          playingIndex === i
                            ? `Stop playing ayah ${a.number}`
                            : `Play ayah ${a.number} from its marked timestamps`
                        }
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-surface-2 text-muted transition-colors hover:border-emerald/60 hover:text-emerald"
                      >
                        {playingIndex === i ? (
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                            <rect x="6" y="5" width="4" height="14" rx="1" />
                            <rect x="14" y="5" width="4" height="14" rx="1" />
                          </svg>
                        ) : (
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M8 5v14l11-7z" />
                          </svg>
                        )}
                      </button>
                      <span className="text-xs text-faint">{a.verseKey}</span>
                    </div>
                    <p
                      dir="rtl"
                      className="arabic mt-1 text-right text-lg leading-relaxed text-fg"
                    >
                      {a.arabic}
                    </p>
                    {a.translation && (
                      <p className="mt-1 text-sm text-muted">{a.translation}</p>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(["startMs", "endMs"] as const).map((field) => (
                    <div
                      key={field}
                      className="rounded-xl border border-border bg-surface px-3 py-2"
                    >
                      <div className="flex items-center justify-between">
                        <button type="button" onClick={() => seekTo(t[field])} title="Seek to this time">
                          <Eyebrow>{field === "startMs" ? "Start" : "End"}</Eyebrow>
                        </button>
                        <TimestampInput
                          label={`Ayah ${t.number} ${field === "startMs" ? "start" : "end"}`}
                          valueMs={t[field]}
                          onChange={(ms) => update(i, field, ms)}
                        />
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => nudge(i, field, -NUDGE_MS)}
                          aria-label={`Move ${field === "startMs" ? "start" : "end"} earlier`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface-2 text-muted transition-colors hover:border-border-strong hover:text-fg"
                        >
                          −
                        </button>
                        <button
                          type="button"
                          onClick={() => nudge(i, field, NUDGE_MS)}
                          aria-label={`Move ${field === "startMs" ? "start" : "end"} later`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface-2 text-muted transition-colors hover:border-border-strong hover:text-fg"
                        >
                          +
                        </button>
                        {field === "startMs" && (
                          <button
                            type="button"
                            onClick={() => setStartToCurrent(i)}
                            className="ml-auto rounded-lg border border-border bg-surface-2 px-2.5 py-1 text-[11px] text-muted transition-colors hover:border-emerald/60 hover:text-emerald"
                            title="Set start to the current audio time"
                          >
                            Set to playhead
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-faint">
          Use the − and + buttons to move a boundary by {NUDGE_MS}ms, or play the
          audio and tap &quot;Set to playhead&quot; to mark where an ayah starts.
        </p>
      </div>
    </div>
  );
}
