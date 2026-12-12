"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { TimeRange } from "@/lib/clips/ranges";

export interface ClipPreview {
  /** For the hidden player of the whole recording. */
  audioRef: RefObject<HTMLAudioElement | null>;
  onPause: () => void;
  isPlaying: (key: string) => boolean;
  /** Where a clip was left, from its start. */
  positionIn: (key: string) => number;
  toggle: (key: string, clip: TimeRange) => void;
  seek: (key: string, clip: TimeRange, positionMs: number) => void;
  stop: () => void;
}

/** Plays single clips of one recording, stopping at each clip's end. */
export function useClipPreview(): ClipPreview {
  const audioRef = useRef<HTMLAudioElement>(null);
  /** The clip last played or sought, and where in it. */
  const [active, setActive] = useState<{ key: string; positionMs: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  const startAtRef = useRef(0);
  const stopAtRef = useRef(0);

  function stop() {
    audioRef.current?.pause();
    setPlaying(false);
  }

  const positionIn = (key: string) => (active?.key === key ? active.positionMs : 0);
  const isPlaying = (key: string) => playing && active?.key === key;

  function toggle(key: string, clip: TimeRange) {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying(key)) {
      stop();
      return;
    }
    const durationMs = clip.endMs - clip.startMs;
    const resumeAt = positionIn(key);
    const positionMs = resumeAt >= durationMs ? 0 : resumeAt;
    startAtRef.current = clip.startMs;
    stopAtRef.current = clip.endMs / 1000;
    audio.currentTime = (clip.startMs + positionMs) / 1000;
    setActive({ key, positionMs });
    void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }

  function seek(key: string, clip: TimeRange, positionMs: number) {
    const audio = audioRef.current;
    if (playing && active?.key !== key) stop();
    setActive({ key, positionMs });
    if (audio && isPlaying(key)) audio.currentTime = (clip.startMs + positionMs) / 1000;
  }

  // Checked every frame so playback stops on the clip's last word and the slider moves
  // smoothly. Browsers pause animation frames in hidden tabs, so a timer and
  // `timeupdate` also stop playback there.
  useEffect(() => {
    const audio = audioRef.current;
    if (!playing || !audio) return;
    let frame = 0;
    let timer = 0;
    const check = () => {
      const reachedEnd = audio.currentTime >= stopAtRef.current;
      if (reachedEnd) audio.pause();
      const positionMs = Math.min(audio.currentTime, stopAtRef.current) * 1000 - startAtRef.current;
      setActive((current) => (current ? { ...current, positionMs } : current));
      return reachedEnd;
    };
    const onFrame = () => {
      if (!check()) frame = requestAnimationFrame(onFrame);
    };
    const scheduleStop = () => {
      window.clearTimeout(timer);
      const remainingMs = ((stopAtRef.current - audio.currentTime) * 1000) / (audio.playbackRate || 1);
      timer = window.setTimeout(check, Math.max(0, remainingMs));
    };
    frame = requestAnimationFrame(onFrame);
    scheduleStop();
    audio.addEventListener("timeupdate", check);
    audio.addEventListener("seeked", scheduleStop);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      audio.removeEventListener("timeupdate", check);
      audio.removeEventListener("seeked", scheduleStop);
    };
  }, [playing]);

  return { audioRef, onPause: () => setPlaying(false), isPlaying, positionIn, toggle, seek, stop };
}
