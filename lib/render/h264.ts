// Which H.264 settings a video of a given size needs.

export const FPS = 30;

/**
 * Target bits-per-pixel-per-frame. Starfield and textured backgrounds are fine
 * noise that a starved encoder smears, and YouTube re-encodes on top, so this
 * follows YouTube's upload guidance: ~6 Mbps at 1080p, ~11 at 1440p, ~25 at 2160p.
 */
const BITS_PER_PIXEL_FRAME = 0.1;
const MIN_VIDEO_BITRATE = 1_200_000;
/** YouTube's recommended ceiling for 2160p at 30fps. */
const MAX_VIDEO_BITRATE = 45_000_000;

const MACROBLOCK_PX = 16;

/** The most macroblocks a level allows in a frame and in a second, from the H.264 standard. */
interface AvcLevel {
  frame: number;
  perSecond: number;
  codecs: string[];
}

/** Widest compatibility first. */
const AVC_LEVELS: AvcLevel[] = [
  // High, Main and Baseline @ 4.0: up to 1080p.
  { frame: 8192, perSecond: 245_760, codecs: ["avc1.640028", "avc1.4d0028", "avc1.42e028"] },
  { frame: 5120, perSecond: 216_000, codecs: ["avc1.640020", "avc1.4d0020"] },
  { frame: 3600, perSecond: 108_000, codecs: ["avc1.42e01f", "avc1.42001f"] },
  // @ 5.0: 1440p, and 2160p when square.
  { frame: 22_080, perSecond: 589_824, codecs: ["avc1.640032", "avc1.4d0032", "avc1.42e032"] },
  // @ 5.1: 2160p.
  { frame: 36_864, perSecond: 983_040, codecs: ["avc1.640033", "avc1.4d0033", "avc1.42e033"] },
];

export function videoBitrate(width: number, height: number): number {
  const target = Math.round(width * height * FPS * BITS_PER_PIXEL_FRAME);
  return Math.min(MAX_VIDEO_BITRATE, Math.max(MIN_VIDEO_BITRATE, target));
}

/** The codecs whose level allows frames this size, in the order to try them. */
export function avcCodecsFor(width: number, height: number): string[] {
  const macroblocks = Math.ceil(width / MACROBLOCK_PX) * Math.ceil(height / MACROBLOCK_PX);
  return AVC_LEVELS.filter(({ frame, perSecond }) => macroblocks <= frame && macroblocks * FPS <= perSecond).flatMap(
    ({ codecs }) => codecs,
  );
}

/** A codec this browser says it encodes at this size, or null. */
export async function pickVideoCodec(width: number, height: number, bitrate: number): Promise<string | null> {
  for (const codec of avcCodecsFor(width, height)) {
    try {
      const { supported } = await VideoEncoder.isConfigSupported({ codec, width, height, bitrate, framerate: FPS });
      if (supported) return codec;
    } catch {
      /* try next */
    }
  }
  return null;
}
