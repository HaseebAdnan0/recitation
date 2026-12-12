"use client";

import { useCallback, useEffect, useRef } from "react";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { usePlanConfig } from "@/hooks/usePlanConfig";
import { loadLogo } from "@/lib/render/brand-logo";
import { drawScene, ensureFontsReady } from "@/lib/render/draw";
import { END_SCREEN_MS } from "@/lib/render/timing";
import { textStateAt } from "@/lib/render/text-state";
import {
  activeEntryAtSceneMs,
  fadeGainAtSceneMs,
  recitationPositionAtSceneMs,
  sourcePositionAtSceneMs,
  type CompiledTimeline,
} from "@/lib/render/audio-fades";
import {
  createBackgroundVideo,
  loadBackgroundImage,
  resolveBackgroundUrl,
  syncedVideoTime,
} from "@/lib/render/media";
import { backgroundOpacityAt, backgroundSwitches, runAt, type BackgroundRun } from "@/lib/render/backgrounds";
import { ASPECT_CSS, ASPECT_DIMENSIONS, clamp, formatTimestamp } from "@/lib/utils";
import type { DisplayVerse } from "@/lib/render/assemble-video";
import type { BackgroundAsset } from "@/lib/types";

/** A synced background drifting further than this from the audio is re-seeked. */
const SYNC_TOLERANCE_SEC = 0.25;

interface Drawable {
  el: HTMLImageElement | HTMLVideoElement;
  size: { width: number; height: number };
}

async function loadDrawable(bg: BackgroundAsset): Promise<Drawable> {
  const url = resolveBackgroundUrl(bg);
  if (bg.type === "photo") {
    const el = await loadBackgroundImage(url);
    return { el, size: { width: el.naturalWidth, height: el.naturalHeight } };
  }
  const el = await createBackgroundVideo(url);
  el.loop = bg.syncOffsetSec === undefined;
  return { el, size: { width: el.videoWidth, height: el.videoHeight } };
}

function seekVideo(el: HTMLVideoElement, seconds: number) {
  el.currentTime = seconds;
}

/** Play or pause a video to match the recitation. */
function followPlayback(el: HTMLVideoElement, isPlaying: boolean) {
  if (isPlaying && el.paused) void el.play().catch(() => {});
  if (!isPlaying && !el.paused) el.pause();
}

function unloadVideo(el: HTMLVideoElement) {
  el.pause();
  el.removeAttribute("src");
  el.load();
}

export function StudioPreview({
  verses,
  timeline,
  backgroundRuns,
  audioUrls,
  sceneMs,
  onSceneMsChange,
  playing,
  onPlayingChange,
  onSourceDuration,
  seekRequest,
  isCovered,
}: {
  verses: DisplayVerse[];
  timeline: CompiledTimeline;
  backgroundRuns: BackgroundRun[];
  audioUrls: Record<string, string>;
  sceneMs: number;
  onSceneMsChange: (ms: number) => void;
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
  onSourceDuration?: (sourceId: string, durationMs: number) => void;
  seekRequest?: { ms: number; nonce: number } | null;
  /** Something else fills the window, so nothing should play. */
  isCovered: boolean;
}) {
  const t = useTranslator();
  const config = usePlanConfig();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const rafRef = useRef<number>(0);
  const drawablesRef = useRef(new Map<string, Drawable>());
  /** The background run on screen. */
  const shownRunRef = useRef<string | null>(null);
  const paintRef = useRef<(index: number) => void>(() => {});
  const loopRef = useRef<() => void>(() => {});

  // Mutable playback state read by the rAF loop without re-subscribing.
  const configRef = useRef(config);
  const versesRef = useRef(verses);
  const timelineRef = useRef(timeline);
  const runsRef = useRef(backgroundRuns);
  const sceneMsRef = useRef(sceneMs);
  /** Time since the recitation ended, while the end screen plays. */
  const pastEndMsRef = useRef(0);
  const playingRef = useRef(playing);
  const activeSliceRef = useRef<{
    sliceIndex: number;
    sourceId: string;
    inSilence: boolean;
    wallStartPerf: number;
    wallStartSceneMs: number;
  } | null>(null);

  const dims = ASPECT_DIMENSIONS[config.aspectRatio];
  const activeIndex = activeEntryAtSceneMs(timeline, sceneMs);

  const paint = useCallback((index: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { word, opacity, endScreen } = textStateAt(
      { ...timelineRef.current, endScreenMs: END_SCREEN_MS },
      sceneMsRef.current + pastEndMsRef.current,
    );
    const run = runAt(runsRef.current, sceneMsRef.current);
    const bg = run?.background;
    const d = bg && drawablesRef.current.get(bg.url);
    if (run && d?.el instanceof HTMLVideoElement && bg?.syncOffsetSec === undefined) {
      const runKey = `${run.startMs} ${bg?.url}`;
      if (shownRunRef.current !== runKey) {
        shownRunRef.current = runKey;
        for (const { el } of drawablesRef.current.values()) {
          if (el instanceof HTMLVideoElement && el !== d.el) el.pause();
        }
        const intoRunSec = Math.max(0, sceneMsRef.current - run.startMs) / 1000;
        d.el.addEventListener("seeked", () => paintRef.current(index), { once: true });
        seekVideo(d.el, intoRunSec % (d.el.duration || Infinity));
      }
      followPlayback(d.el, playingRef.current);
    }
    drawScene(ctx, canvas.width, canvas.height, {
      config: configRef.current,
      content: versesRef.current[index],
      // Paused mid-fade, the text or background would be missing.
      state: { word, opacity: playingRef.current ? opacity : 1, endScreen },
      background: d?.el ?? null,
      backgroundSize: d?.size ?? null,
      backgroundOpacity: playingRef.current
        ? backgroundOpacityAt(backgroundSwitches(runsRef.current), sceneMsRef.current)
        : 1,
    });
  }, []);

  const pauseAllAudio = useCallback(() => {
    for (const el of audioElsRef.current.values()) {
      el.pause();
    }
  }, []);

  const syncBackground = useCallback(
    (sourceSec: number, isPlaying: boolean, onSettled?: () => void) => {
      const bg = runAt(runsRef.current, sceneMsRef.current)?.background;
      const drawable = bg && drawablesRef.current.get(bg.url);
      if (!drawable || !(drawable.el instanceof HTMLVideoElement) || !bg) return;
      const target = syncedVideoTime(bg, sourceSec);
      if (target === null) return;
      const video = drawable.el;
      if (Math.abs(video.currentTime - target) > SYNC_TOLERANCE_SEC) {
        if (onSettled) video.addEventListener("seeked", onSettled, { once: true });
        seekVideo(video, target);
      }
      if (isPlaying && video.paused) void video.play().catch(() => {});
      if (!isPlaying && !video.paused) video.pause();
    },
    [],
  );

  /** Play the background along with the recitation, holding it while a translation is read. */
  const followRecitation = useCallback(
    (atSceneMs: number) => {
      const recitation = recitationPositionAtSceneMs(timelineRef.current, atSceneMs);
      if (recitation) syncBackground(recitation.sourceMs / 1000, !recitation.inSilence);
    },
    [syncBackground],
  );

  // Keep refs in sync post-commit.
  useEffect(() => {
    configRef.current = config;
    versesRef.current = verses;
    timelineRef.current = timeline;
    runsRef.current = backgroundRuns;
    paintRef.current = paint;
    sceneMsRef.current = sceneMs;
    playingRef.current = playing;
  });

  // Load the backgrounds in use, and unload the rest.
  const backgroundsKey = [...new Set(backgroundRuns.flatMap(({ background }) => (background ? [background.url] : [])))].join("\n");
  useEffect(() => {
    let cancelled = false;
    const drawables = drawablesRef.current;
    const wanted = new Map(
      runsRef.current.flatMap(({ background }) => (background ? [[background.url, background] as const] : [])),
    );
    for (const [url, { el }] of drawables) {
      if (wanted.has(url)) continue;
      if (el instanceof HTMLVideoElement) unloadVideo(el);
      drawables.delete(url);
    }
    shownRunRef.current = null;
    const repaint = () => paint(activeEntryAtSceneMs(timelineRef.current, sceneMsRef.current));
    repaint();

    const load = async (bg: BackgroundAsset) => {
      const drawable = await loadDrawable(bg);
      if (cancelled) {
        if (drawable.el instanceof HTMLVideoElement) unloadVideo(drawable.el);
        return;
      }
      drawables.set(bg.url, drawable);
      if (bg.syncOffsetSec !== undefined) {
        const pos = recitationPositionAtSceneMs(timelineRef.current, sceneMsRef.current);
        syncBackground((pos?.sourceMs ?? 0) / 1000, playingRef.current, repaint);
      }
      repaint();
    };
    for (const [url, bg] of wanted) {
      if (!drawables.has(url)) load(bg).catch((err) => console.warn("A background did not load", err));
    }
    return () => {
      cancelled = true;
    };
  }, [backgroundsKey, paint, syncBackground]);

  useEffect(() => {
    const drawables = drawablesRef.current;
    return () => {
      for (const { el } of drawables.values()) if (el instanceof HTMLVideoElement) unloadVideo(el);
      drawables.clear();
    };
  }, []);

  // Repaint canvas when visual config, verses, or active index changes while paused.
  useEffect(() => {
    const logoReady = loadLogo(config.branding).catch((err) => console.warn("The logo did not load", err));
    Promise.all([ensureFontsReady(verses), logoReady]).then(() => paint(activeIndex));
  }, [config, verses, backgroundRuns, activeIndex, playing, paint]);

  const pause = useCallback(() => {
    pauseAllAudio();
    activeSliceRef.current = null;
    pastEndMsRef.current = 0;
    cancelAnimationFrame(rafRef.current);
    const pos = recitationPositionAtSceneMs(timelineRef.current, sceneMsRef.current);
    if (pos) syncBackground(pos.sourceMs / 1000, false);
    onPlayingChange(false);
  }, [pauseAllAudio, syncBackground, onPlayingChange]);

  useEffect(() => {
    if (isCovered) pause();
  }, [isCovered, pause]);

  /** Start playing a specific scene timestamp inside `timelineRef.current`. */
  const engagePlaybackAt = useCallback(
    async (targetSceneMs: number): Promise<boolean> => {
      const tl = timelineRef.current;
      const pos = sourcePositionAtSceneMs(tl, targetSceneMs);
      if (!pos) return false;
      pauseAllAudio();

      const gain = clamp(fadeGainAtSceneMs(tl, targetSceneMs), 0, 1);
      if (pos.inSilence) {
        activeSliceRef.current = {
          sliceIndex: pos.sliceIndex,
          sourceId: pos.sourceId,
          inSilence: true,
          wallStartPerf: performance.now(),
          wallStartSceneMs: targetSceneMs,
        };
        followRecitation(targetSceneMs);
        return true;
      }

      const el = audioElsRef.current.get(pos.sourceId);
      if (!el) return false;
      el.currentTime = pos.sourceMs / 1000;
      el.volume = gain;
      activeSliceRef.current = {
        sliceIndex: pos.sliceIndex,
        sourceId: pos.sourceId,
        inSilence: false,
        wallStartPerf: performance.now(),
        wallStartSceneMs: targetSceneMs,
      };
      try {
        await el.play();
      } catch (err) {
        console.error("Preview playback failed:", err);
        activeSliceRef.current = null;
        return false;
      }
      followRecitation(targetSceneMs);
      return true;
    },
    [pauseAllAudio, followRecitation],
  );

  const loop = useCallback(() => {
    const tl = timelineRef.current;
    const state = activeSliceRef.current;
    if (!state || tl.durationMs <= 0) return;

    const slice = tl.slices[state.sliceIndex];
    if (!slice) {
      pause();
      return;
    }

    let nextSceneMs: number;
    if (state.inSilence) {
      nextSceneMs = state.wallStartSceneMs + (performance.now() - state.wallStartPerf);
    } else {
      const el = audioElsRef.current.get(state.sourceId);
      if (!el) {
        pause();
        return;
      }
      const audioElapsedMs = el.currentTime * 1000 - slice.sourceStartMs;
      nextSceneMs = slice.sceneStartMs + slice.padBeforeMs + audioElapsedMs;
      // Guard against browser seeking overshoot or stall at end of source file.
      if (el.ended) {
        nextSceneMs = slice.sceneEndMs - slice.padAfterMs;
      }
    }

    if (nextSceneMs >= tl.durationMs - 10) {
      pauseAllAudio();
      activeSliceRef.current = null;
      sceneMsRef.current = tl.durationMs;
      onSceneMsChange(tl.durationMs);
      const lastIdx = Math.max(0, tl.compiledEntries.length - 1);
      paint(lastIdx);
      const endPos = recitationPositionAtSceneMs(tl, tl.durationMs);
      if (endPos) syncBackground(endPos.sourceMs / 1000, false);
      if (!configRef.current.showEndScreen) {
        onPlayingChange(false);
        return;
      }
      const endedAt = performance.now();
      const playEndScreen = () => {
        pastEndMsRef.current = performance.now() - endedAt;
        paint(lastIdx);
        if (pastEndMsRef.current >= END_SCREEN_MS) pause();
        else rafRef.current = requestAnimationFrame(playEndScreen);
      };
      playEndScreen();
      return;
    }

    const pos = sourcePositionAtSceneMs(tl, nextSceneMs);
    if (!pos) {
      pause();
      return;
    }

    // Transition smoothly across silence/audio boundaries or disjoint combined clips.
    if (
      pos.sliceIndex !== state.sliceIndex ||
      pos.sourceId !== state.sourceId ||
      pos.inSilence !== state.inSilence
    ) {
      void engagePlaybackAt(nextSceneMs).then((ok) => {
        if (ok) rafRef.current = requestAnimationFrame(() => loopRef.current());
        else pause();
      });
      sceneMsRef.current = nextSceneMs;
      onSceneMsChange(nextSceneMs);
      paint(activeEntryAtSceneMs(tl, nextSceneMs));
      return;
    }

    if (!pos.inSilence) {
      const el = audioElsRef.current.get(pos.sourceId);
      if (el) el.volume = clamp(fadeGainAtSceneMs(tl, nextSceneMs), 0, 1);
    }

    sceneMsRef.current = nextSceneMs;
    onSceneMsChange(nextSceneMs);
    followRecitation(nextSceneMs);
    paint(activeEntryAtSceneMs(tl, nextSceneMs));
    rafRef.current = requestAnimationFrame(() => loopRef.current());
  }, [pause, pauseAllAudio, engagePlaybackAt, onSceneMsChange, onPlayingChange, paint, syncBackground, followRecitation]);

  useEffect(() => {
    loopRef.current = loop;
  }, [loop]);

  const play = useCallback(async () => {
    const tl = timelineRef.current;
    if (tl.durationMs <= 0) return;
    const startMs = sceneMsRef.current >= tl.durationMs - 20 ? 0 : sceneMsRef.current;
    sceneMsRef.current = startMs;
    onSceneMsChange(startMs);
    const ok = await engagePlaybackAt(startMs);
    if (!ok) {
      onPlayingChange(false);
      return;
    }
    onPlayingChange(true);
    rafRef.current = requestAnimationFrame(() => loopRef.current());
  }, [engagePlaybackAt, onSceneMsChange, onPlayingChange]);

  const seekToSceneMs = useCallback(
    (targetMs: number) => {
      const tl = timelineRef.current;
      const clamped = clamp(targetMs, 0, tl.durationMs);
      const wasPlaying = playingRef.current;
      if (wasPlaying) {
        cancelAnimationFrame(rafRef.current);
      }
      sceneMsRef.current = clamped;
      pastEndMsRef.current = 0;
      shownRunRef.current = null;
      onSceneMsChange(clamped);
      const idx = activeEntryAtSceneMs(tl, clamped);
      const pos = sourcePositionAtSceneMs(tl, clamped);
      if (wasPlaying) {
        void engagePlaybackAt(clamped).then((ok) => {
          if (ok) rafRef.current = requestAnimationFrame(() => loopRef.current());
          else onPlayingChange(false);
        });
      } else if (pos) {
        const el = audioElsRef.current.get(pos.sourceId);
        if (el) {
          try {
            el.currentTime = pos.sourceMs / 1000;
          } catch {
            /* metadata may still be loading */
          }
        }
        const recitation = recitationPositionAtSceneMs(tl, clamped);
        if (recitation) syncBackground(recitation.sourceMs / 1000, false, () => paint(idx));
      }
      paint(idx);
    },
    [engagePlaybackAt, onSceneMsChange, onPlayingChange, paint, syncBackground],
  );

  // Respond to external seek requests from the bottom timeline scrubber.
  useEffect(() => {
    if (!seekRequest) return;
    seekToSceneMs(seekRequest.ms);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seekRequest?.nonce]);

  const goTo = useCallback(
    (index: number) => {
      const entries = timelineRef.current.compiledEntries;
      if (entries.length === 0) return;
      const idx = clamp(index, 0, entries.length - 1);
      pause();
      seekToSceneMs(entries[idx].sceneStartMs);
    },
    [pause, seekToSceneMs],
  );

  // Pause if timeline duration collapses or unmounts.
  useEffect(() => {
    if (sceneMsRef.current > timeline.durationMs) {
      sceneMsRef.current = 0;
      onSceneMsChange(0);
    }
  }, [timeline.durationMs, onSceneMsChange]);

  useEffect(() => {
    const els = audioElsRef.current;
    return () => {
      cancelAnimationFrame(rafRef.current);
      for (const el of els.values()) el.pause();
    };
  }, []);

  const total = timeline.compiledEntries.length;
  const activeVerse = verses[activeIndex];
  const sourceEntries = Object.entries(audioUrls);

  return (
    <div dir="ltr" className="flex w-full flex-col items-center gap-3">
      <div
        className="relative w-full overflow-hidden rounded-2xl border border-border bg-black shadow-2xl"
        style={{
          aspectRatio: ASPECT_CSS[config.aspectRatio],
          maxWidth: `min(44rem, calc(46vh * ${dims.width} / ${dims.height}))`,
        }}
      >
        <canvas
          ref={canvasRef}
          width={dims.width}
          height={dims.height}
          className="absolute inset-0 h-full w-full"
        />
        {sourceEntries.map(([sourceId, url]) => (
          <audio
            key={sourceId}
            ref={(el) => {
              if (el) audioElsRef.current.set(sourceId, el);
              else audioElsRef.current.delete(sourceId);
            }}
            src={url}
            crossOrigin={url.startsWith("blob:") ? undefined : "anonymous"}
            preload="auto"
            onLoadedMetadata={(e) => {
              const dur = e.currentTarget.duration;
              if (Number.isFinite(dur) && dur > 0) {
                onSourceDuration?.(sourceId, Math.round(dur * 1000));
              }
            }}
            className="hidden"
          />
        ))}
      </div>

      {/* Transport bar */}
      <div className="flex flex-wrap items-center justify-center gap-2 rounded-full border border-border bg-surface px-2.5 py-1.5">
        <button
          type="button"
          onClick={() => goTo(activeIndex - 1)}
          disabled={activeIndex <= 0}
          className="grid h-8 w-8 place-items-center rounded-full text-muted transition-colors hover:text-fg disabled:opacity-30"
          aria-label={t("studio.previousScreen")}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => (playing ? pause() : void play())}
          className="flex h-8 items-center gap-2 rounded-full bg-white/10 px-4 text-xs font-medium text-fg transition-colors hover:bg-white/15"
        >
          {playing ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
          {t(playing ? "studio.pause" : "studio.preview")}
        </button>
        <button
          type="button"
          onClick={() => goTo(activeIndex + 1)}
          disabled={activeIndex >= total - 1}
          className="grid h-8 w-8 place-items-center rounded-full text-muted transition-colors hover:text-fg disabled:opacity-30"
          aria-label={t("studio.nextScreen")}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </button>
        <span className="h-4 w-px bg-border" />
        <span className="px-1.5 text-xs tabular-nums text-muted">
          {formatTimestamp(sceneMs)} / {formatTimestamp(timeline.durationMs)}
        </span>
        {activeVerse && (
          <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs tabular-nums text-gold">
            {activeVerse.verseKey}
          </span>
        )}
      </div>
    </div>
  );
}
