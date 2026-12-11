import { BRAND_SITE } from "@/lib/brand";
import type { TextState } from "@/lib/render/text-state";
import type { StudioConfig, TranslationFont } from "@/lib/types";

/** Canvas-usable font families (loaded via the Google Fonts <link>). */
export const ARABIC_FAMILY = '"Amiri", serif';
export const TRANSLATION_FAMILY: Record<TranslationFont, string> = {
  sans: 'Arial, "Helvetica Neue", Helvetica, sans-serif',
  cinzel: '"Cinzel", serif',
};

/** The gold and black of the site. */
const BRAND_GOLD = "#cf9f52";
const BRAND_DARK = "#07090b";
const BRAND_OPACITY = 0.9;
const LOGO_PX = 78;
const LOGO_GAP_PX = 16;
const FOOTER_PX = 44;
const FOOTER_OPACITY = 0.75;
const FOOTER_SHADOW = { shadowOpacity: 0.55, shadowBlur: 10 };
const END_SCREEN = {
  callToAction: "Make Quran videos like this",
  callPx: 46,
  sitePx: 84,
  logoPx: 220,
  /** How much smaller it starts. */
  growth: 0.08,
};
const SHADOW_OFFSET_PX = 2;
/** Taller than this, height to width, is a reel, short or story. */
const TALL_RATIO = 1.5;

/** Reference dimension the px sizes are authored against. */
const REF = 1080;

/**
 * A 2D drawing context backed by either an on-screen `<canvas>` (live preview,
 * main thread) or an `OffscreenCanvas` (the export worker / main-thread
 * compositing). The draw helpers below only use methods common to both, so they
 * accept either.
 */
type Canvas2DContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The words of one screen. */
export interface TextContent {
  arabic: string;
  /** The same Arabic a word at a time, so the one being said can stand out. */
  arabicWords?: string[];
  translation?: string;
  /** Surah and ayah, for the footer. */
  reference?: string;
}

export interface TextLayer {
  config: StudioConfig;
  content: TextContent | undefined;
  state: Pick<TextState, "word" | "opacity" | "endScreen">;
}

export interface SceneInput extends TextLayer {
  /** Current background frame (video element, image, or null for plain bg). */
  background: CanvasImageSource | null;
  /** Natural size of the background source, for cover-fit. */
  backgroundSize?: { width: number; height: number } | null;
  /** From 0 (black) to 1, for fading from one background to the next. */
  backgroundOpacity?: number;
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

/** Greedy wrap of words into lines that fit `maxWidth`. */
function wrapWords(ctx: Canvas2DContext, words: string[], maxWidth: number): string[][] {
  const lines: string[][] = [];
  for (const word of words) {
    const line = lines.at(-1);
    if (line && ctx.measureText([...line, word].join(" ")).width <= maxWidth) line.push(word);
    else lines.push([word]);
  }
  return lines;
}

const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean);

function setDirection(ctx: Canvas2DContext, direction: "rtl" | "ltr") {
  (ctx as CanvasRenderingContext2D).direction = direction;
}

/** Draw a centered line of Arabic with one of its words, if any, in the highlight color. */
function drawArabicLine(
  ctx: Canvas2DContext,
  words: string[],
  highlighted: number,
  centerX: number,
  y: number,
  { textColor: color, highlightColor, shadowSpread: spread }: StudioConfig,
) {
  // A canvas shadow has no spread, so an outline in the shadow's color widens it.
  if (spread > 0) ctx.strokeText(words.join(" "), centerX, y);
  ctx.fillStyle = color;
  if (highlighted < 0 || highlighted >= words.length) {
    ctx.fillText(words.join(" "), centerX, y);
    return;
  }
  const rightX = centerX + ctx.measureText(words.join(" ")).width / 2;
  ctx.textAlign = "right";
  words.forEach((word, i) => {
    const before = i > 0 ? ctx.measureText(`${words.slice(0, i).join(" ")} `).width : 0;
    ctx.fillStyle = i === highlighted ? highlightColor : color;
    ctx.fillText(word, rightX - before, y);
  });
  ctx.textAlign = "center";
}

function setShadow(
  ctx: Canvas2DContext,
  scale: number,
  { shadowOpacity, shadowBlur }: Pick<StudioConfig, "shadowOpacity" | "shadowBlur">,
) {
  ctx.shadowColor = `rgba(0,0,0,${shadowOpacity})`;
  ctx.shadowBlur = shadowBlur * scale;
  ctx.shadowOffsetY = SHADOW_OFFSET_PX * scale;
}

interface Corner {
  /** Share of the width left empty on the right. */
  right: number;
  /** Share of the height above the logo's middle. */
  top: number;
}

/** Reels, TikTok and Shorts put buttons over the top of a tall video, and down the lower right. */
const BRAND_CORNER_TALL: Corner = { right: 0.045, top: 0.105 };
const BRAND_CORNER: Corner = { right: 0.04, top: 0.065 };
const FOOTER_TOP_TALL = 0.84;
const FOOTER_TOP = 0.95;

const isTall = (cw: number, ch: number) => ch / cw > TALL_RATIO;

/** The logo mark of components/layout/Logo.tsx, centered on a point. */
function drawLogoMark(ctx: Canvas2DContext, centerX: number, centerY: number, size: number) {
  const unit = size / 52;
  const circle = (x: number, y: number, radius: number) => {
    ctx.moveTo(centerX + (x + radius) * unit, centerY + y * unit);
    ctx.arc(centerX + x * unit, centerY + y * unit, radius * unit, 0, Math.PI * 2);
  };
  ctx.fillStyle = BRAND_GOLD;
  ctx.beginPath();
  circle(0, 0, 20);
  for (let petal = 0; petal < 8; petal++) {
    const angle = (petal * Math.PI) / 4;
    circle(18 * Math.cos(angle), 18 * Math.sin(angle), 8);
  }
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.strokeStyle = BRAND_DARK;
  ctx.fillStyle = BRAND_DARK;
  ctx.lineWidth = 1.75 * unit;
  ctx.beginPath();
  circle(0, 0, 18);
  ctx.stroke();
  ctx.lineWidth = 2 * unit;
  ctx.beginPath();
  ctx.moveTo(centerX - 5 * unit, centerY - 9.5 * unit);
  ctx.lineTo(centerX + 11 * unit, centerY);
  ctx.lineTo(centerX - 5 * unit, centerY + 9.5 * unit);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

/** The logo and site address, in the top right corner. */
function drawBrand(ctx: Canvas2DContext, cw: number, ch: number, scale: number) {
  const { right, top } = isTall(cw, ch) ? BRAND_CORNER_TALL : BRAND_CORNER;
  const rightX = cw * (1 - right);
  const centerY = ch * top;
  ctx.globalAlpha = BRAND_OPACITY;
  setShadow(ctx, scale, FOOTER_SHADOW);
  ctx.font = `600 ${FOOTER_PX * scale}px ${TRANSLATION_FAMILY.sans}`;
  ctx.fillStyle = "#ffffff";
  setDirection(ctx, "ltr");
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(BRAND_SITE, rightX, centerY);
  const textWidth = ctx.measureText(BRAND_SITE).width;
  drawLogoMark(ctx, rightX - textWidth - (LOGO_GAP_PX + LOGO_PX / 2) * scale, centerY, LOGO_PX * scale);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.globalAlpha = 1;
}

/** The closing invitation, coming in as `shown` goes from 0 to 1. */
function drawEndScreen(ctx: Canvas2DContext, cw: number, ch: number, scale: number, shown: number) {
  const { callToAction, callPx, sitePx, logoPx, growth } = END_SCREEN;
  ctx.save();
  // The ayah is gone before the invitation appears, so neither covers the other.
  const covered = Math.min(1, shown * 2);
  const invited = Math.max(0, shown * 2 - 1);
  ctx.globalAlpha = covered;
  ctx.fillStyle = BRAND_DARK;
  ctx.fillRect(0, 0, cw, ch);

  ctx.globalAlpha = invited;
  const size = scale * (1 - growth * (1 - invited) ** 2);
  ctx.translate(cw / 2, ch / 2);
  ctx.scale(size, size);
  drawLogoMark(ctx, 0, -logoPx * 0.75, logoPx);
  setDirection(ctx, "ltr");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `400 ${callPx}px ${TRANSLATION_FAMILY.sans}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(callToAction, 0, callPx * 1.7);
  ctx.font = `700 ${sitePx}px ${TRANSLATION_FAMILY.sans}`;
  ctx.fillStyle = BRAND_GOLD;
  ctx.fillText(BRAND_SITE, 0, callPx * 1.7 + sitePx * 1.25);
  ctx.restore();
}

function drawFooter(ctx: Canvas2DContext, cw: number, ch: number, scale: number, reference: string) {
  ctx.globalAlpha = FOOTER_OPACITY;
  setShadow(ctx, scale, FOOTER_SHADOW);
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 ${FOOTER_PX * scale}px ${TRANSLATION_FAMILY.sans}`;
  setDirection(ctx, "ltr");
  ctx.fillText(reference, cw / 2, ch * (isTall(cw, ch) ? FOOTER_TOP_TALL : FOOTER_TOP));
  ctx.globalAlpha = 1;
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
    backgroundOpacity?: number;
    overlayOpacity: number;
  },
) {
  const { background, backgroundSize, backgroundOpacity = 1, overlayOpacity } = opts;

  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = "#07090b";
  ctx.fillRect(0, 0, cw, ch);
  if (background) {
    ctx.globalAlpha = backgroundOpacity;
    try {
      drawCover(ctx, background, backgroundSize, cw, ch);
    } catch {
      /* tainted/again-later frame — keep base fill */
    }
    ctx.globalAlpha = 1;
  }

  if (overlayOpacity > 0) {
    ctx.fillStyle = `rgba(0,0,0,${overlayOpacity})`;
    ctx.fillRect(0, 0, cw, ch);
  }
}

/**
 * Draw the text block (Arabic + translation, with a legibility shadow) and the
 * footer onto whatever is already in `ctx`. Split out so the exporter can cache
 * it on a transparent layer instead of drawing shadowed text every frame.
 */
export function drawTextLayer(ctx: Canvas2DContext, cw: number, ch: number, { config, content, state }: TextLayer) {
  const scale = Math.min(cw, ch) / REF;

  const maxWidth = cw * 0.84;
  const arabicPx = config.arabicSize * scale;
  const arabicLH = arabicPx * config.lineSpacing;
  const translationPx = config.translationSize * scale;
  const translationLH = translationPx * 1.5;
  const gap = config.showArabic ? arabicPx * 0.7 : 0;
  const arabicFont = `700 ${arabicPx}px ${ARABIC_FAMILY}`;
  const translationFont = `400 ${translationPx}px ${TRANSLATION_FAMILY[config.translationFont]}`;

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  ctx.font = arabicFont;
  setDirection(ctx, "rtl");
  const arabicWords = content?.arabicWords ?? wordsOf(content?.arabic ?? "");
  const arabicLines = config.showArabic ? wrapWords(ctx, arabicWords, maxWidth) : [];

  const translation = config.showTranslation ? content?.translation : undefined;
  ctx.font = translationFont;
  setDirection(ctx, "ltr");
  const translationLines = wrapWords(ctx, wordsOf(translation ?? ""), maxWidth);

  const arabicBlock = arabicLines.length * arabicLH;
  const translationBlock = translationLines.length * translationLH;
  let y = (ch - arabicBlock - (translation ? gap + translationBlock : 0)) / 2;

  setShadow(ctx, scale, config);
  ctx.lineJoin = "round";
  ctx.lineWidth = config.shadowSpread * 2 * scale;
  ctx.strokeStyle = ctx.shadowColor;

  ctx.globalAlpha = state.opacity;
  ctx.font = arabicFont;
  setDirection(ctx, "rtl");
  let firstOfLine = 0;
  for (const line of arabicLines) {
    const highlighted = state.word === null ? -1 : state.word - firstOfLine;
    drawArabicLine(ctx, line, highlighted, cw / 2, y + arabicPx, config);
    firstOfLine += line.length;
    y += arabicLH;
  }

  ctx.font = translationFont;
  ctx.fillStyle = config.textColor;
  setDirection(ctx, "ltr");
  y += gap;
  for (const line of translationLines) {
    if (config.shadowSpread > 0) ctx.strokeText(line.join(" "), cw / 2, y + translationPx);
    ctx.fillText(line.join(" "), cw / 2, y + translationPx);
    y += translationLH;
  }

  if (config.showReference && content?.reference) drawFooter(ctx, cw, ch, scale, content.reference);
  drawBrand(ctx, cw, ch, scale);

  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  if (state.endScreen) drawEndScreen(ctx, cw, ch, scale, state.endScreen);
}

/**
 * Draw one full composited frame: background (cover) → dark overlay → text and
 * footer. Used by the live preview (and as the single-call path) so preview
 * and export stay pixel-identical.
 */
export function drawScene(ctx: CanvasRenderingContext2D, cw: number, ch: number, input: SceneInput) {
  drawBackground(ctx, cw, ch, {
    background: input.background,
    backgroundSize: input.backgroundSize,
    backgroundOpacity: input.backgroundOpacity,
    overlayOpacity: input.config.overlayOpacity,
  });
  drawTextLayer(ctx, cw, ch, input);
}
