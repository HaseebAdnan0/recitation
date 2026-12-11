import { activeIndexAt, type Timeline } from "@/lib/render/timing";
import { clamp } from "@/lib/utils";

/** How long text takes to fade in or out when it changes. */
const FADE_MS = 300;
/** A short screen spends at most this much of its time on each fade. */
const MAX_FADE_SHARE = 0.25;
/** Opacity moves in steps, so frames that look the same are drawn once. */
const OPACITY_STEPS = 10;

/** What the text looks like at one moment. */
export interface TextState {
  /** Which screen's text is showing. */
  index: number;
  /** The word being said, if its time is known. */
  word: number | null;
  opacity: number;
}

export const textStateKey = ({ index, word, opacity }: TextState) => `${index}/${word}/${opacity}`;

/** The text on screen at a time on the timeline, fading between one screen and the next. */
export function textStateAt(timeline: Timeline, ms: number): TextState {
  const index = activeIndexAt(timeline, ms);
  const entry = timeline.entries[index];
  if (!entry) return { index, word: null, opacity: 1 };
  const next = timeline.entries[index + 1];
  const endMs = next?.startMs ?? entry.endMs;
  const fadeMs = Math.max(1, Math.min(FADE_MS, (endMs - entry.startMs) * MAX_FADE_SHARE));
  const fadeIn = index === 0 || entry.continues ? 1 : (ms - entry.startMs) / fadeMs;
  const fadeOut = !next || next.continues ? 1 : (endMs - ms) / fadeMs;
  const opacity = Math.round(clamp(Math.min(fadeIn, fadeOut), 0, 1) * OPACITY_STEPS) / OPACITY_STEPS;
  const word = entry.wordTimes?.findLast(([, startMs]) => startMs <= ms)?.[0] ?? null;
  return { index, word, opacity };
}
