import type { StudioConfig, TranslationFont } from "@/lib/types";

/** Canvas-usable font families (loaded via the Google Fonts <link>). */
export const ARABIC_FAMILY = '"Amiri", serif';
export const TRANSLATION_FAMILY: Record<TranslationFont, string> = {
  sans: 'Arial, "Helvetica Neue", Helvetica, sans-serif',
  cinzel: '"Cinzel", serif',
};

/** Reference dimension the px sizes are authored against. */
const REF = 1080;

/**
 * A 2D drawing context backed by either an on-screen `<canvas>` (live preview,
 * main thread) or an `OffscreenCanvas` (the export worker / main-thread
 * compositing). The draw helpers below only use methods common to both, so they
 * accept either.
 */
type Canvas2DContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface SceneInput {
  config: StudioConfig;
  arabic: string;
  translation?: string;
  /** Current background frame (video element, image, or null for plain bg). */
  background: CanvasImageSource | null;
  /** Natural size of the background source, for cover-fit. */
  backgroundSize?: { width: number; height: number } | null;
}

/** Ensure the canvas fonts are ready before drawing text. */
export async function ensureFontsReady(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load('700 72px "Amiri"'),
      document.fonts.load('400 32px "Cinzel"'),
      document.fonts.load('400 32px Arial'),
    ]);
    await document.fonts.ready;
  } catch {
    /* best-effort */
  }
}

/** Cover-fit draw of an image/video onto the whole canvas. */
function drawCover(
  ctx: Canvas2DContext,
  src: CanvasImageSource,
  natural: { width: number; height: number } | null | undefined,
  cw: number,
  ch: number,
) {
  let sw = natural?.width ?? 0;
  let sh = natural?.height ?? 0;
  // Fall back to intrinsic sizing when natural size isn't provided.
  if (!sw || !sh) {
    const anySrc = src as { videoWidth?: number; videoHeight?: number; width?: number; height?: number };
    sw = anySrc.videoWidth || anySrc.width || cw;
    sh = anySrc.videoHeight || anySrc.height || ch;
  }
  const scale = Math.max(cw / sw, ch / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.drawImage(src, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
}

/** Greedy word-wrap into lines that fit `maxWidth`. */
function wrapLines(ctx: Canvas2DContext, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Draw just the background layer: base fill → background (cover) → dark overlay.
 * Split out from {@link drawScene} so the exporter can render a static
 * background once (image / no background) and reuse it across frames.
 */
export function drawBackground(
  ctx: Canvas2DContext,
  cw: number,
  ch: number,
  opts: {
    background: CanvasImageSource | null;
    backgroundSize?: { width: number; height: number } | null;
    overlayOpacity: number;
  },
) {
  const { background, backgroundSize, overlayOpacity } = opts;

  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = "#07090b";
  ctx.fillRect(0, 0, cw, ch);
  if (background) {
    try {
      drawCover(ctx, background, backgroundSize, cw, ch);
    } catch {
      /* tainted/again-later frame — keep base fill */
    }
  }

  if (overlayOpacity > 0) {
    ctx.fillStyle = `rgba(0,0,0,${overlayOpacity})`;
    ctx.fillRect(0, 0, cw, ch);
  }
}

/**
 * Draw just the text block (Arabic ayah + translation, with legibility shadow)
 * onto whatever is already in `ctx`. Split out so the exporter can cache it on
 * a transparent layer per ayah (it only changes when the active ayah changes)
 * instead of re-measuring/re-rendering shadowed text every frame.
 */
export function drawTextLayer(
  ctx: Canvas2DContext,
  cw: number,
  ch: number,
  input: Pick<SceneInput, "config" | "arabic" | "translation">,
) {
  const { config, arabic, translation } = input;
  const scale = Math.min(cw, ch) / REF;

  // Text block (measured, then centered vertically as a group)
  const maxWidth = cw * 0.84;
  const arabicPx = config.arabicSize * scale;
  const arabicLH = arabicPx * config.lineSpacing;
  const translationPx = config.translationSize * scale;
  const translationLH = translationPx * 1.5;
  const gap = config.showArabic ? arabicPx * 0.7 : 0;

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Measure Arabic
  ctx.font = `700 ${arabicPx}px ${ARABIC_FAMILY}`;
  (ctx as CanvasRenderingContext2D & { direction: string }).direction = "rtl";
  const arabicLines = config.showArabic ? wrapLines(ctx, arabic, maxWidth) : [];

  // Measure translation
  let translationLines: string[] = [];
  const showTranslation = config.showTranslation && !!translation;
  if (showTranslation) {
    ctx.font = `400 ${translationPx}px ${TRANSLATION_FAMILY[config.translationFont]}`;
    (ctx as CanvasRenderingContext2D & { direction: string }).direction = "ltr";
    translationLines = wrapLines(ctx, translation!, maxWidth);
  }

  const arabicBlock = arabicLines.length * arabicLH;
  const translationBlock = translationLines.length * translationLH;
  const totalHeight = arabicBlock + (showTranslation ? gap + translationBlock : 0);
  let y = (ch - totalHeight) / 2;

  // Legibility shadow over busy video backgrounds.
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = Math.max(2, 10 * scale);
  ctx.shadowOffsetY = 2 * scale;
  ctx.fillStyle = config.textColor;

  // Draw Arabic
  ctx.font = `700 ${arabicPx}px ${ARABIC_FAMILY}`;
  (ctx as CanvasRenderingContext2D & { direction: string }).direction = "rtl";
  for (const line of arabicLines) {
    ctx.fillText(line, cw / 2, y + arabicPx);
    y += arabicLH;
  }

  // Draw translation
  if (showTranslation) {
    y += gap;
    ctx.font = `400 ${translationPx}px ${TRANSLATION_FAMILY[config.translationFont]}`;
    (ctx as CanvasRenderingContext2D & { direction: string }).direction = "ltr";
    for (const line of translationLines) {
      ctx.fillText(line, cw / 2, y + translationPx);
      y += translationLH;
    }
  }

  // reset shadow
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
}

/**
 * Draw one full composited frame: background (cover) → dark overlay → centered
 * Arabic ayah → centered translation. Used by the live preview (and as the
 * single-call path) so preview and export stay pixel-identical.
 */
export function drawScene(ctx: CanvasRenderingContext2D, cw: number, ch: number, input: SceneInput) {
  drawBackground(ctx, cw, ch, {
    background: input.background,
    backgroundSize: input.backgroundSize,
    overlayOpacity: input.config.overlayOpacity,
  });
  drawTextLayer(ctx, cw, ch, input);
}
