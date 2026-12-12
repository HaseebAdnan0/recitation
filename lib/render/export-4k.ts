// Whether this browser can make a 2160p video, which many phones and older computers can't.

import { STANDARD_MAX_RESOLUTION } from "@/lib/plans/studio-config";
import { FPS, pickVideoCodec, videoBitrate } from "@/lib/render/h264";
import { isWebCodecsExportSupported } from "@/lib/render/webcodecs-exporter";
import { AUDIO_BITRATE } from "@/lib/render/webcodecs-worker-protocol";
import type { AspectRatio, StudioConfig } from "@/lib/types";
import { resolveExportDimensions } from "@/lib/utils";

const TRIAL_TIMEOUT_MS = 15_000;
const TRIAL_SAMPLE_RATE = 44_100;

const checks = new Map<AspectRatio, Promise<boolean>>();

/** Whether this browser encodes 2160p in a shape. Checked once for each. */
export function canExport2160p(aspect: AspectRatio): Promise<boolean> {
  const check = checks.get(aspect) ?? encodesTrialFrame(aspect).catch(() => false);
  checks.set(aspect, check);
  return check;
}

/** The settings this browser can export with: at most 1440p where 2160p won't encode. */
export async function exportableConfig(config: StudioConfig): Promise<StudioConfig> {
  if (config.resolution !== "2160p" || (await canExport2160p(config.aspectRatio))) return config;
  return { ...config, resolution: STANDARD_MAX_RESOLUTION };
}

/** Browsers sometimes claim a size their encoder then refuses, so this encodes a real frame. */
async function encodesTrialFrame(aspect: AspectRatio): Promise<boolean> {
  if (!isWebCodecsExportSupported()) return false;
  const aac = await AudioEncoder.isConfigSupported({
    codec: "mp4a.40.2",
    sampleRate: TRIAL_SAMPLE_RATE,
    numberOfChannels: 2,
    bitrate: AUDIO_BITRATE,
  });
  const { width, height } = resolveExportDimensions(aspect, "2160p");
  const bitrate = videoBitrate(width, height);
  const codec = await pickVideoCodec(width, height, bitrate);
  if (!aac.supported || !codec) return false;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  if (!canvas.getContext("2d", { alpha: false })) return false;

  let encoder: VideoEncoder | null = null;
  let timer = 0;
  try {
    return await new Promise<boolean>((resolve) => {
      timer = window.setTimeout(() => resolve(false), TRIAL_TIMEOUT_MS);
      encoder = new VideoEncoder({ output: () => resolve(true), error: () => resolve(false) });
      encoder.configure({ codec, width, height, bitrate, framerate: FPS, avc: { format: "avc" } });
      const frame = new VideoFrame(canvas, { timestamp: 0 });
      encoder.encode(frame, { keyFrame: true });
      frame.close();
      encoder.flush().catch(() => resolve(false));
    });
  } finally {
    window.clearTimeout(timer);
    closeEncoder(encoder);
  }
}

function closeEncoder(encoder: VideoEncoder | null) {
  if (encoder && encoder.state !== "closed") encoder.close();
}
