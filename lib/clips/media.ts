// ─────────────────────────────────────────────────────────────────────────
// Browser-side media work for the clip finder, on mediabunny (WebCodecs).
// Everything streams from the File, so hour-long videos are never fully
// decoded into memory.
//   - `extractSpeechAudio`  small mono audio track to send for transcription
//   - `analyseRecitation`   loudness + pitch features for clip scoring
//   - `cutClipAudio`        one clip's audio as WAV, for the Studio
// ─────────────────────────────────────────────────────────────────────────

import { FeatureExtractor, type FeatureTrack } from "@/lib/clips/features";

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
  trim: { start: number; end: number } | undefined,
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
    trim,
  });
  if (!conversion.isValid) throw new Error("This file has no audio track we can read.");
  const report = throttled(onProgress);
  if (report) conversion.onProgress = (fraction) => report(fraction);
  await conversion.execute();
  const buffer = output.target.buffer;
  if (!buffer) throw new Error("Audio conversion produced no data.");
  return new Blob([buffer], { type: format === "ogg" ? "audio/ogg" : "audio/wav" });
}

/** A compact mono audio track from any audio or video file. */
export async function extractSpeechAudio(file: Blob, onProgress?: Progress): Promise<File> {
  const { canEncodeAudio } = await import("mediabunny");
  const blob = (await canEncodeAudio("opus"))
    ? await convert(file, "ogg", { bitrate: SPEECH_BITRATE }, undefined, onProgress)
    : await convert(file, "wav", { sampleRate: FALLBACK_WAV_RATE }, undefined, onProgress);
  const extension = blob.type === "audio/ogg" ? "ogg" : "wav";
  return new File([blob], `recitation.${extension}`, { type: blob.type });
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

/** One clip's audio, as a WAV the Studio can decode anywhere. */
export async function cutClipAudio(file: Blob, startMs: number, endMs: number): Promise<Blob> {
  return convert(file, "wav", {}, { start: startMs / 1000, end: endMs / 1000 });
}
