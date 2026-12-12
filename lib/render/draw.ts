import { BRAND_SITE } from "@/lib/brand";
import { AYAHTV_BRANDING, endScreenText, type BrandCorner, type Branding } from "@/lib/branding/branding";
import { loadArabicFamilies, scriptFamily } from "@/lib/render/arabic-fonts";
import { readyLogo } from "@/lib/render/brand-logo";
import type { TextState } from "@/lib/render/text-state";
import { loadTranslationFonts } from "@/lib/render/translation-fonts";
import { textDirection, translationFamily, wrapText } from "@/lib/render/translation-text";
import type { StudioConfig, TranslationFont } from "@/lib/types";

/** Canvas-usable font families (loaded via the Google Fonts <link>). */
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
/** The most room a user's own logo takes in its corner. */
const OWN_LOGO_BOX = { width: 280, height: 110 };
const FOOTER_PX = 44;
const FOOTER_OPACITY = 0.75;
const FOOTER_SHADOW = { shadowOpacity: 0.55, shadowBlur: 10 };
const END_SCREEN = {
  callPx: 46,
  sitePx: 84,
  logoPx: 220,
  ownLogoBox: { width: 560, height: 220 },
  /** Share of the width its text can fill. */
  textWidth: 0.88,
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
  /** The family `arabic` is drawn in. */
  arabicFamily?: string;
  /** The same Arabic a word at a time, so the one being said can stand out. */
  arabicWords?: string[];
  /** The family of each of those words, when they differ, as mushaf pages do. */
  arabicFamilies?: string[];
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

/** Ensure the canvas fonts, those of `contents` included, are ready before drawing text. */
export async function ensureFontsReady(contents: readonly (TextContent | undefined)[] = []): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  const arabicFamilies = contents.flatMap((content) => [
    content?.arabicFamily ?? DEFAULT_ARABIC_FAMILY,
    ...(content?.arabicFamilies ?? []),
  ]);
  const translationLetters = [...new Set(contents.flatMap((content) => [...(content?.translation ?? "")]))].join("");
  try {
    await Promise.all([
      loadArabicFamilies([DEFAULT_ARABIC_FAMILY, ...arabicFamilies]),
      loadTranslationFonts(translationLetters),
      document.fonts.load('400 32px "Cinzel"', translationLetters || undefined),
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

/** One Arabic word, with the font it is drawn in and its width there. */
interface PlacedWord {
  text: string;
  font: string;
  width: number;
}

const DEFAULT_ARABIC_FAMILY = scriptFamily("uthmani");
const arabicFont = (px: number, family: string) => `400 ${px}px "${family}"`;

/** Measure each Arabic word in its own font. */
function placeWords(ctx: Canvas2DContext, content: TextContent | undefined, px: number): PlacedWord[] {
  const baseFamily = content?.arabicFamily ?? DEFAULT_ARABIC_FAMILY;
  const words = content?.arabicWords ?? wordsOf(content?.arabic ?? "");
  return words.map((text, i) => {
    const font = arabicFont(px, content?.arabicFamilies?.[i] ?? baseFamily);
    ctx.font = font;
    return { text, font, width: ctx.measureText(text).width };
  });
}

/** Greedy wrap of measured words into lines that fit `maxWidth`. */
function wrapPlaced(words: PlacedWord[], space: number, maxWidth: number): PlacedWord[][] {
  const lines: PlacedWord[][] = [];
  let lineWidth = 0;
  for (const word of words) {
    const line = lines.at(-1);
    if (line && lineWidth + space + word.width <= maxWidth) {
      line.push(word);
      lineWidth += space + word.width;
    } else {
      lines.push([word]);
      lineWidth = word.width;
    }
  }
  return lines;
}

const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean);

function setDirection(ctx: Canvas2DContext, direction: "rtl" | "ltr") {
  (ctx as CanvasRenderingContext2D).direction = direction;
}

/** Draw a centered line of Arabic, right to left, with one of its words, if any, in the highlight color. */
function drawArabicLine(
  ctx: Canvas2DContext,
  words: PlacedWord[],
  space: number,
  highlighted: number,
  centerX: number,
  y: number,
  { textColor: color, highlightColor, shadowSpread: spread }: StudioConfig,
) {
  const lineWidth = words.reduce((sum, word) => sum + word.width, 0) + space * (words.length - 1);
  const rightEdges: number[] = [];
  let x = centerX + lineWidth / 2;
  for (const word of words) {
    rightEdges.push(x);
    x -= word.width + space;
  }
  ctx.textAlign = "right";
  // A canvas shadow has no spread, so an outline in the shadow's color widens it. Outlines go
  // under every word's fill, so one word's outline never covers the next.
  if (spread > 0) {
    words.forEach((word, i) => {
      ctx.font = word.font;
      ctx.strokeText(word.text, rightEdges[i], y);
    });
  }
  words.forEach((word, i) => {
    ctx.font = word.font;
    ctx.fillStyle = i === highlighted ? highlightColor : color;
    ctx.fillText(word.text, rightEdges[i], y);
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
  /** Share of the width left empty beside the logo. */
  side: number;
  /** Share of the height above the logo's middle. */
  top: number;
}

/** Reels, TikTok and Shorts put buttons over the top of a tall video, and down the lower right. */
const BRAND_CORNER_TALL: Corner = { side: 0.045, top: 0.105 };
const BRAND_CORNER: Corner = { side: 0.04, top: 0.065 };
const FOOTER_TOP_TALL = 0.84;
const FOOTER_TOP = 0.95;
/** A bottom logo sits this far above the footer, so a long surah name never runs into it. */
const ABOVE_FOOTER_PX = 115;

const isTall = (cw: number, ch: number) => ch / cw > TALL_RATIO;
const footerY = (cw: number, ch: number) => ch * (isTall(cw, ch) ? FOOTER_TOP_TALL : FOOTER_TOP);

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

/** The user's own logo, as large as fits a box, at `align` of the way from its left edge. */
function drawOwnLogo(
  ctx: Canvas2DContext,
  logo: HTMLImageElement,
  x: number,
  centerY: number,
  box: { width: number; height: number },
  align: 0 | 0.5 | 1,
) {
  const fit = Math.min(box.width / logo.naturalWidth, box.height / logo.naturalHeight);
  const width = logo.naturalWidth * fit;
  const height = logo.naturalHeight * fit;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(logo, x - width * align, centerY - height / 2, width, height);
}

/** The middle of a logo in a corner, and the edge it lines up with. */
function cornerPlace(cw: number, ch: number, scale: number, corner: BrandCorner) {
  const { side, top } = isTall(cw, ch) ? BRAND_CORNER_TALL : BRAND_CORNER;
  const isLeft = corner.endsWith("left");
  return {
    isLeft,
    edgeX: isLeft ? cw * side : cw * (1 - side),
    centerY: corner.startsWith("bottom") ? footerY(cw, ch) - ABOVE_FOOTER_PX * scale : ch * top,
  };
}

/** AyahTV's logo and site address, or the user's own logo, in a corner. */
function drawBrand(ctx: Canvas2DContext, cw: number, ch: number, scale: number, { logo, image, corner }: Branding) {
  if (logo === "none") return;
  const { isLeft, edgeX, centerY } = cornerPlace(cw, ch, scale, corner);
  ctx.globalAlpha = BRAND_OPACITY;
  setShadow(ctx, scale, FOOTER_SHADOW);
  if (logo === "own") {
    const own = readyLogo(image);
    const box = { width: OWN_LOGO_BOX.width * scale, height: OWN_LOGO_BOX.height * scale };
    if (own) drawOwnLogo(ctx, own, edgeX, centerY, box, isLeft ? 0 : 1);
    ctx.globalAlpha = 1;
    return;
  }
  ctx.font = `600 ${FOOTER_PX * scale}px ${TRANSLATION_FAMILY.sans}`;
  ctx.fillStyle = "#ffffff";
  setDirection(ctx, "ltr");
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const textWidth = ctx.measureText(BRAND_SITE).width;
  const rightX = isLeft ? edgeX + (LOGO_PX + LOGO_GAP_PX) * scale + textWidth : edgeX;
  ctx.fillText(BRAND_SITE, rightX, centerY);
  drawLogoMark(ctx, rightX - textWidth - (LOGO_GAP_PX + LOGO_PX / 2) * scale, centerY, LOGO_PX * scale);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.globalAlpha = 1;
}

/** A centered line of the end screen, smaller when it would not fit. */
function drawEndLine(ctx: Canvas2DContext, text: string, y: number, weight: number, px: number, maxWidth: number) {
  const fontAt = (size: number) => `${weight} ${size}px ${TRANSLATION_FAMILY.sans}`;
  setDirection(ctx, textDirection(text));
  ctx.font = fontAt(px);
  const { width } = ctx.measureText(text);
  if (width > maxWidth) ctx.font = fontAt((px * maxWidth) / width);
  ctx.fillText(text, 0, y);
}

/** The closing invitation, coming in as `shown` goes from 0 to 1. */
function drawEndScreen(ctx: Canvas2DContext, cw: number, ch: number, scale: number, shown: number, branding: Branding) {
  const { callPx, sitePx, logoPx, ownLogoBox, textWidth, growth } = END_SCREEN;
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

  const { line, site } = endScreenText(branding);
  const own = branding.logo === "own" ? readyLogo(branding.image) : null;
  const logoY = line || site ? -logoPx * 0.75 : 0;
  if (branding.logo === "ayahtv") drawLogoMark(ctx, 0, logoY, logoPx);
  if (own) drawOwnLogo(ctx, own, 0, logoY, ownLogoBox, 0.5);

  const maxWidth = (cw / scale) * textWidth;
  const siteGap = sitePx * 1.25;
  const isTextOnly = branding.logo === "none";
  const firstY = isTextOnly ? (line && site ? -siteGap / 2 : 0) : callPx * 1.7;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  if (line) drawEndLine(ctx, line, firstY, 400, callPx, maxWidth);
  ctx.fillStyle = BRAND_GOLD;
  if (site) drawEndLine(ctx, site, line ? firstY + siteGap : firstY, 700, sitePx, maxWidth);
  ctx.restore();
}

function drawFooter(ctx: Canvas2DContext, cw: number, ch: number, scale: number, reference: string) {
  ctx.globalAlpha = FOOTER_OPACITY;
  setShadow(ctx, scale, FOOTER_SHADOW);
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 ${FOOTER_PX * scale}px ${TRANSLATION_FAMILY.sans}`;
  setDirection(ctx, "ltr");
  ctx.fillText(reference, cw / 2, footerY(cw, ch));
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
  const branding = config.branding ?? AYAHTV_BRANDING;

  const maxWidth = cw * 0.84;
  const arabicPx = config.arabicSize * scale;
  const arabicLH = arabicPx * config.lineSpacing;
  const translationPx = config.translationSize * scale;
  const translationLH = translationPx * 1.5;
  const gap = config.showArabic ? arabicPx * 0.7 : 0;

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  setDirection(ctx, "rtl");
  ctx.font = arabicFont(arabicPx, DEFAULT_ARABIC_FAMILY);
  const space = ctx.measureText(" ").width;
  const arabicLines = config.showArabic ? wrapPlaced(placeWords(ctx, content, arabicPx), space, maxWidth) : [];

  const translation = (config.showTranslation && content?.translation) || "";
  const translationFont = `400 ${translationPx}px ${translationFamily(translation, TRANSLATION_FAMILY[config.translationFont])}`;
  const translationDirection = textDirection(translation);
  ctx.font = translationFont;
  setDirection(ctx, translationDirection);
  const translationLines = wrapText(translation, maxWidth, (line) => ctx.measureText(line).width);

  const arabicBlock = arabicLines.length * arabicLH;
  const translationBlock = translationLines.length * translationLH;
  let y = (ch - arabicBlock - (translation ? gap + translationBlock : 0)) / 2;

  setShadow(ctx, scale, config);
  ctx.lineJoin = "round";
  ctx.lineWidth = config.shadowSpread * 2 * scale;
  ctx.strokeStyle = ctx.shadowColor;

  ctx.globalAlpha = state.opacity;
  setDirection(ctx, "rtl");
  let firstOfLine = 0;
  for (const line of arabicLines) {
    const highlighted = state.word === null ? -1 : state.word - firstOfLine;
    drawArabicLine(ctx, line, space, highlighted, cw / 2, y + arabicPx, config);
    firstOfLine += line.length;
    y += arabicLH;
  }

  ctx.font = translationFont;
  ctx.fillStyle = config.textColor;
  setDirection(ctx, translationDirection);
  y += gap;
  for (const line of translationLines) {
    if (config.shadowSpread > 0) ctx.strokeText(line, cw / 2, y + translationPx);
    ctx.fillText(line, cw / 2, y + translationPx);
    y += translationLH;
  }

  if (config.showReference && content?.reference) drawFooter(ctx, cw, ch, scale, content.reference);
  drawBrand(ctx, cw, ch, scale, branding);

  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  if (state.endScreen) drawEndScreen(ctx, cw, ch, scale, state.endScreen, branding);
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
