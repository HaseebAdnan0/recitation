// ─────────────────────────────────────────────────────────────────────────
// Browser-side media work for the clip finder, on mediabunny (WebCodecs).
// Everything streams from the File, so hour-long videos are never fully
// decoded into memory.
//   - `extractSpeechPieces` small mono audio pieces to send for transcription
//   - `analyseRecitation`   loudness + pitch features for clip scoring
//   - `downloadRecitation`  a reciter's recording already on the platform
//   - `cutClipAudio`        one clip's audio as WAV, for the Studio
// ─────────────────────────────────────────────────────────────────────────

import { FeatureExtractor, type FeatureTrack } from "@/lib/clips/features";
import { pieceSpans } from "@/lib/align/pieces";

/** Width of the still used as the clip background's thumbnail. */
const POSTER_WIDTH = 320;
/** Speech-grade Opus: small uploads, plenty for recognition. */
const SPEECH_BITRATE = 32_000;
/** Fallback when the browser cannot encode Opus (e.g. older Safari). */
const FALLBACK_WAV_RATE = 16_000;

/** Report progress in whole-percent steps; decoders call back per tiny buffer. */
const PROGRESS_STEP = 0.01;

type Progress = (fraction: number) => void;

function throttled(onProgress: Progress | undefined): Progress | undefined {
  if (!onProgress) return undefined;
  let last = -1;
  return (fraction) => {
    if (fraction < 1 && fraction - last < PROGRESS_STEP) return;
    last = fraction;
    onProgress(fraction);
  };
}

async function openInput(file: Blob) {
  const { Input, BlobSource, ALL_FORMATS } = await import("mediabunny");
  return new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
}

async function convert(
  file: Blob,
  format: "ogg" | "wav",
  audio: { sampleRate?: number; bitrate?: number },
  span: { startMs: number; endMs: number },
  onProgress?: Progress,
): Promise<Blob> {
  const mb = await import("mediabunny");
  const input = await openInput(file);
  const output = new mb.Output({
    format: format === "ogg" ? new mb.OggOutputFormat() : new mb.WavOutputFormat(),
    target: new mb.BufferTarget(),
  });
  const conversion = await mb.Conversion.init({
    input,
    output,
    video: { discard: true },
    audio: {
      numberOfChannels: 1,
      codec: format === "ogg" ? "opus" : "pcm-s16",
      ...audio,
    },
    trim: { start: span.startMs / 1000, end: span.endMs / 1000 },
  });
  if (!conversion.isValid) throw new Error("This file has no readable audio track. Choose another file.");
  const report = throttled(onProgress);
  if (report) conversion.onProgress = (fraction) => report(fraction);
  await conversion.execute();
  const buffer = output.target.buffer;
  if (!buffer) throw new Error("Audio conversion produced no data.");
  return new Blob([buffer], { type: format === "ogg" ? "audio/ogg" : "audio/wav" });
}

/** Length of an audio or video file. */
export async function durationMsOf(file: Blob): Promise<number> {
  const input = await openInput(file);
  return (await input.computeDuration().finally(() => input.dispose())) * 1000;
}

/** Download a remote recitation into memory, reporting progress. */
export async function downloadRecitation(
  url: string,
  name: string,
  { onProgress, maxBytes = Infinity }: { onProgress?: Progress; maxBytes?: number } = {},
): Promise<File> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error("Downloading the recitation failed. Try again or choose another reciter.");
  const total = Number(response.headers.get("content-length")) || 0;
  if (total > maxBytes) {
    await response.body.cancel();
    throw new Error("This recording is too long for the Studio. Choose a shorter one.");
  }
  const report = throttled(onProgress);
  const parts: BlobPart[] = [];
  let received = 0;
  const reader = response.body.getReader();
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    parts.push(chunk.value);
    received += chunk.value.byteLength;
    if (report && total > 0) report(Math.min(1, received / total));
  }
  const type = response.headers.get("content-type") ?? "audio/mpeg";
  return new File(parts, name, { type });
}

export interface SpeechPiece {
  audio: File;
  /** Where the piece starts in the recording. */
  offsetMs: number;
}

/**
 * Compact mono audio from any audio or video file, cut into overlapping
 * pieces of `PIECE_MS` so each transcription request stays small and fast.
 */
export async function extractSpeechPieces(file: Blob, onProgress?: Progress): Promise<SpeechPiece[]> {
  const { canEncodeAudio } = await import("mediabunny");
  const durationMs = await durationMsOf(file);
  const opus = await canEncodeAudio("opus");
  const spans = pieceSpans(durationMs);
  const pieces: SpeechPiece[] = [];
  for (const [i, span] of spans.entries()) {
    const report = onProgress && ((fraction: number) => onProgress((i + fraction) / spans.length));
    const blob = opus
      ? await convert(file, "ogg", { bitrate: SPEECH_BITRATE }, span, report)
      : await convert(file, "wav", { sampleRate: FALLBACK_WAV_RATE }, span, report);
    const extension = blob.type === "audio/ogg" ? "ogg" : "wav";
    pieces.push({ audio: new File([blob], `recitation-${i + 1}.${extension}`, { type: blob.type }), offsetMs: span.startMs });
  }
  return pieces;
}

/** Loudness and pitch features for the whole recording, plus its length. */
export async function analyseRecitation(
  file: Blob,
  onProgress?: Progress,
): Promise<{ track: FeatureTrack; durationSec: number }> {
  const { AudioBufferSink } = await import("mediabunny");
  const input = await openInput(file);
  const audioTrack = await input.getPrimaryAudioTrack();
  if (!audioTrack) throw new Error("This file has no audio track.");
  const durationSec = await input.computeDuration();

  const report = throttled(onProgress);
  const extractor = new FeatureExtractor(audioTrack.sampleRate);
  const sink = new AudioBufferSink(audioTrack);
  for await (const { buffer, timestamp } of sink.buffers()) {
    extractor.push(buffer.getChannelData(0));
    if (report && durationSec > 0) report(Math.min(1, timestamp / durationSec));
  }
  return { track: extractor.finish(), durationSec };
}

/** Wrap mono samples (-1..1) as a 16-bit PCM WAV file. */
function wavFromMono(samples: Float32Array, sampleRate: number): Blob {
  const headerBytes = 44;
  const bytesPerSample = 2;
  const dataBytes = samples.length * bytesPerSample;
  const view = new DataView(new ArrayBuffer(headerBytes + dataBytes));
  const text = (offset: number, value: string) =>
    [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, headerBytes - 8 + dataBytes, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 8 * bytesPerSample, true);
  text(36, "data");
  view.setUint32(40, dataBytes, true);
  samples.forEach((sample, i) => {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(headerBytes + i * bytesPerSample, Math.round(clamped * 0x7fff), true);
  });
  return new Blob([view.buffer], { type: "audio/wav" });
}

/**
 * One clip's audio, as a WAV the Studio can decode anywhere. Samples are placed
 * by hand because mediabunny's trimmed conversion rejects cuts that fall
 * between two samples ("Timestamps must be non-negative").
 */
export async function cutClipAudio(file: Blob, startMs: number, endMs: number): Promise<Blob> {
  const { AudioBufferSink } = await import("mediabunny");
  const input = await openInput(file);
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error("This file has no audio track.");
    const startSec = startMs / 1000;
    const sampleRate = track.sampleRate;
    const samples = new Float32Array(Math.max(1, Math.round(((endMs - startMs) / 1000) * sampleRate)));
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(startSec, endMs / 1000)) {
      const offset = Math.round((timestamp - startSec) * sampleRate);
      for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        buffer.getChannelData(channel).forEach((sample, i) => {
          const at = offset + i;
          if (at >= 0 && at < samples.length) samples[at] += sample / buffer.numberOfChannels;
        });
      }
    }
    return wavFromMono(samples, sampleRate);
  } finally {
    input.dispose();
  }
}

/** Size and a small JPEG still of a video file at `atSec`, or null for audio-only files. */
export async function videoPoster(
  file: Blob,
  atSec: number,
): Promise<{ width: number; height: number; dataUrl: string } | null> {
  const { CanvasSink } = await import("mediabunny");
  const input = await openInput(file);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) return null;
    const width = await track.getDisplayWidth();
    const height = await track.getDisplayHeight();
    const sink = new CanvasSink(track, { width: POSTER_WIDTH, height: Math.round((POSTER_WIDTH * height) / width), fit: "fill" });
    const frame = await sink.getCanvas(atSec);
    if (!frame) return null;
    const canvas = frame.canvas;
    const blob =
      canvas instanceof OffscreenCanvas
        ? await canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 })
        : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
    if (!blob) return null;
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(blob);
    });
    return { width, height, dataUrl };
  } finally {
    input.dispose();
  }
}
