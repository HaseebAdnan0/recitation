"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useStudio } from "@/lib/store";
import { drawScene, ensureFontsReady } from "@/lib/render/draw";
import { activeIndexAt, type Timeline } from "@/lib/render/timing";
import {
  createBackgroundVideo,
  loadBackgroundImage,
  resolveBackgroundUrl,
  syncedVideoTime,
} from "@/lib/render/media";
import { ASPECT_CSS, ASPECT_DIMENSIONS, clamp } from "@/lib/utils";
import type { BackgroundAsset } from "@/lib/types";

export interface DisplayVerse {
  number: number;
  arabic: string;
  translation?: string;
}

/** A synced background drifting further than this from the audio is re-seeked. */
const SYNC_TOLERANCE_SEC = 0.25;

type Drawable =
  | { el: HTMLImageElement | HTMLVideoElement; size: { width: number; height: number } }
  | null;

export function StudioPreview({
  verses,
  timeline,
  audioUrl,
}: {
  verses: DisplayVerse[];
  timeline: Timeline;
  audioUrl: string;
}) {
  const config = useStudio((s) => s.config);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const rafRef = useRef<number>(0);
  const drawableRef = useRef<Drawable>(null);
  const loopRef = useRef(() => {});

  const [playing, setPlaying] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const dims = ASPECT_DIMENSIONS[config.aspectRatio];

  // Keep latest config/verses in refs for the rAF loop.
  const configRef = useRef(config);
  const versesRef = useRef(verses);

  const paint = useCallback((index: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const v = versesRef.current[index];
    const d = drawableRef.current;
    drawScene(ctx, canvas.width, canvas.height, {
      config: configRef.current,
      arabic: v?.arabic ?? "",
      translation: v?.translation,
      background: d?.el ?? null,
      backgroundSize: d?.size ?? null,
    });
  }, []);

  /**
   * Keep a synced background video at the frame matching `audioSec`, playing
   * or paused with the audio. `onSettled` repaints once a seek lands.
   */
  const syncBackground = useCallback((audioSec: number, playing: boolean, onSettled?: () => void) => {
    const drawable = drawableRef.current;
    const bg = configRef.current.background;
    if (!drawable || !(drawable.el instanceof HTMLVideoElement) || !bg) return;
    const target = syncedVideoTime(bg, audioSec);
    if (target === null) return;
    const video = drawable.el;
    if (Math.abs(video.currentTime - target) > SYNC_TOLERANCE_SEC) {
      if (onSettled) video.addEventListener("seeked", onSettled, { once: true });
      video.currentTime = target;
    }
    if (playing && video.paused) void video.play().catch(() => {});
    if (!playing && !video.paused) video.pause();
  }, []);

  // Load background whenever the selection changes.
  useEffect(() => {
    let cancelled = false;
    // An object URL minted *by this effect* for the video element (if any), so
    // it can be revoked on teardown. The asset's own `bg.url` is owned by the
    // store (BackgroundPanel) and must never be revoked here.
    let createdObjectUrl: string | null = null;

    // Fully release a background video so it stops decoding and frees memory.
    const teardownVideo = (el: HTMLVideoElement) => {
      el.pause();
      el.removeAttribute("src");
      el.load();
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
        createdObjectUrl = null;
      }
    };

    // Tear down the previously-mounted background video before replacing it.
    const prev = drawableRef.current;
    if (prev && prev.el instanceof HTMLVideoElement) teardownVideo(prev.el);

    const bg: BackgroundAsset | null = config.background;
    if (!bg) {
      drawableRef.current = null;
      paint(activeIndex);
      return;
    }
    const url = resolveBackgroundUrl(bg);
    (async () => {
      try {
        if (bg.type === "video") {
          const el = await createBackgroundVideo(url);
          if (cancelled) {
            teardownVideo(el);
            return;
          }
          drawableRef.current = {
            el,
            size: { width: el.videoWidth, height: el.videoHeight },
          };
          if (bg.syncOffsetSec === undefined) {
            el.play().catch(() => {});
          } else {
            el.loop = false;
            const audioSec = audioRef.current?.currentTime ?? timeline.audioStartMs / 1000;
            syncBackground(audioSec, false, () => paint(activeIndex));
          }
        } else {
          const el = await loadBackgroundImage(url);
          if (cancelled) return;
          drawableRef.current = {
            el,
            size: { width: el.naturalWidth, height: el.naturalHeight },
          };
        }
        paint(activeIndex);
      } catch {
        drawableRef.current = null;
      }
    })();
    return () => {
      cancelled = true;
      // If the live drawable is a video, fully release it on cleanup and drop
      // the reference so a freed element is never drawn or torn down twice.
      const current = drawableRef.current;
      if (current && current.el instanceof HTMLVideoElement) {
        teardownVideo(current.el);
        drawableRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.background]);

  // Sync latest config/verses into refs post-commit (read by the rAF loop).
  useEffect(() => {
    configRef.current = config;
    versesRef.current = verses;
  });

  // Redraw the static frame on config / verse / active changes (when paused).
  useEffect(() => {
    ensureFontsReady().then(() => paint(activeIndex));
  }, [config, verses, activeIndex, paint]);

  // Reset to first verse when the timeline changes.
  useEffect(() => {
    setActiveIndex(0);
    setPlaying(false);
    const a = audioRef.current;
    if (a) {
      a.pause();
      a.currentTime = timeline.audioStartMs / 1000;
    }
  }, [timeline.audioStartMs, timeline.audioEndMs, audioUrl]);

  const loop = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    const audioMs = a.currentTime * 1000;
    if (audioMs >= timeline.audioEndMs - 10) {
      a.pause();
      setPlaying(false);
      const last = timeline.entries.length - 1;
      setActiveIndex(last);
      paint(last);
      return;
    }
    const idx = activeIndexAt(timeline, audioMs);
    syncBackground(a.currentTime, true);
    setActiveIndex(idx);
    paint(idx);
    rafRef.current = requestAnimationFrame(() => loopRef.current());
  }, [timeline, paint, syncBackground]);

  // Keep loopRef pointing at the latest loop for self-scheduling rAF frames.
  useEffect(() => {
    loopRef.current = loop;
  }, [loop]);

  const play = useCallback(async () => {
    const a = audioRef.current;
    if (!a) return;
    const audioMs = a.currentTime * 1000;
    if (audioMs < timeline.audioStartMs || audioMs >= timeline.audioEndMs - 10) {
      a.currentTime = timeline.audioStartMs / 1000;
    }
    try {
      // Call play() synchronously within the click gesture — awaiting anything
      // first (e.g. fonts) would forfeit the user-gesture autoplay grant.
      await a.play();
    } catch (err) {
      // A CORS-tainted source or denied autoplay grant rejects here; surface it
      // instead of failing silently, and keep the UI in a paused state.
      console.error("Preview playback failed:", err);
      setPlaying(false);
      return;
    }
    setPlaying(true);
    rafRef.current = requestAnimationFrame(loop);
  }, [timeline, loop]);

  const pause = useCallback(() => {
    const a = audioRef.current;
    a?.pause();
    if (a) syncBackground(a.currentTime, false);
    setPlaying(false);
    cancelAnimationFrame(rafRef.current);
  }, [syncBackground]);

  const goTo = useCallback(
    (index: number) => {
      const idx = clamp(index, 0, timeline.entries.length - 1);
      const a = audioRef.current;
      pause();
      if (a && timeline.entries[idx]) {
        a.currentTime = timeline.entries[idx].startMs / 1000;
        syncBackground(a.currentTime, false, () => paint(idx));
      }
      setActiveIndex(idx);
      paint(idx);
    },
    [timeline, pause, paint, syncBackground],
  );

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const total = timeline.entries.length;

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div
        className="relative w-full overflow-hidden rounded-2xl border border-border bg-black"
        // The box keeps its exact aspect ratio while fitting BOTH a max width
        // (48rem) and a max height (62vh). Capping the width at `62vh × ratio`
        // is what bounds the height to 62vh for tall ratios without a separate
        // max-height clamp (which would squash the canvas off-ratio).
        style={{
          aspectRatio: ASPECT_CSS[config.aspectRatio],
          maxWidth: `min(48rem, calc(62vh * ${dims.width} / ${dims.height}))`,
        }}
      >
        <canvas
          ref={canvasRef}
          width={dims.width}
          height={dims.height}
          className="absolute inset-0 h-full w-full"
        />
        <audio
          ref={audioRef}
          src={audioUrl}
          crossOrigin={audioUrl.startsWith("blob:") ? undefined : "anonymous"}
          preload="auto"
          className="hidden"
        />
      </div>

      {/* Transport */}
      <div className="flex items-center gap-3 rounded-full border border-border bg-surface px-2 py-1.5">
        <button
          onClick={() => goTo(activeIndex - 1)}
          disabled={activeIndex <= 0}
          className="grid h-8 w-8 place-items-center rounded-full text-muted transition-colors hover:text-fg disabled:opacity-30"
          aria-label="Previous verse"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <button
          onClick={() => (playing ? pause() : play())}
          className="flex h-9 items-center gap-2 rounded-full bg-white/10 px-4 text-sm font-medium text-fg transition-colors hover:bg-white/15"
        >
          {playing ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
          )}
          {playing ? "Pause" : "Preview"}
        </button>
        <span className="px-1 text-xs tabular-nums text-faint">
          {total ? activeIndex + 1 : 0} / {total}
        </span>
        <button
          onClick={() => goTo(activeIndex + 1)}
          disabled={activeIndex >= total - 1}
          className="grid h-8 w-8 place-items-center rounded-full text-muted transition-colors hover:text-fg disabled:opacity-30"
          aria-label="Next verse"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </button>
      </div>
    </div>
  );
}
