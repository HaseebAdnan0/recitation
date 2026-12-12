// ─────────────────────────────────────────────────────────────────────────
// The text of a video on its own, over a transparent background, to lay over
// other footage in a video editor.
// ─────────────────────────────────────────────────────────────────────────

import { AYAHTV_BRANDING } from "@/lib/branding/branding";
import { drawTextLayer, type TextLayer } from "@/lib/render/draw";
import type { ExportInput } from "@/lib/render/export-shared";
import { textStateAt, textStateKey, type TextState } from "@/lib/render/text-state";
import type { Timeline } from "@/lib/render/timing";

export type CaptionScene = Pick<ExportInput, "config" | "verses" | "timeline">;

/** A screen's words and when they show, until the next screen's take over. */
export interface CaptionScreen {
  index: number;
  startMs: number;
  endMs: number;
}

/** Frames in a row that look the same. */
export interface CaptionRun {
  state: TextState;
  frames: number;
}

/** The project's text as designed, without its logo and end screen. */
export function captionScene({ config, verses, timeline }: CaptionScene): CaptionScene {
  return {
    config: { ...config, branding: { ...AYAHTV_BRANDING, logo: "none" } },
    verses,
    timeline: { ...timeline, endScreenMs: undefined },
  };
}

/** One for each change of words, with no gaps between. */
export function captionScreens({ entries }: Timeline): CaptionScreen[] {
  const screens: CaptionScreen[] = [];
  entries.forEach(({ startMs, endMs, continues }, index) => {
    const previous = screens.at(-1);
    if (previous && continues) {
      previous.endMs = endMs;
      return;
    }
    if (previous) previous.endMs = startMs;
    screens.push({ index, startMs, endMs });
  });
  return screens;
}

/** The whole video as runs of frames, each drawn once. */
export function captionRuns(timeline: Timeline, fps: number): CaptionRun[] {
  const runs: CaptionRun[] = [];
  const frameCount = Math.max(1, Math.round((timeline.durationMs / 1000) * fps));
  let lastKey = "";
  for (let frame = 0; frame < frameCount; frame++) {
    const state = textStateAt(timeline, timeline.audioStartMs + (frame * 1000) / fps);
    const key = textStateKey(state);
    if (key === lastKey) runs[runs.length - 1].frames += 1;
    else runs.push({ state, frames: 1 });
    lastKey = key;
  }
  return runs;
}

/** Draw one moment's text, leaving every other pixel transparent. */
export function drawCaption(
  ctx: CanvasRenderingContext2D,
  { config, verses }: CaptionScene,
  state: TextLayer["state"] & Pick<TextState, "index">,
) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  drawTextLayer(ctx, width, height, { config, content: verses[state.index], state });
}
