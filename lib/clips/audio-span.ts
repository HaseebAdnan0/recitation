import type { InputAudioTrack } from "mediabunny";

export interface AudioSpan {
  sampleRate: number;
  /** One array of samples per channel; silent wherever the track has no audio. */
  channelData: Float32Array[];
}

function silence(sampleRate: number, seconds: number): AudioSpan {
  return { sampleRate, channelData: [new Float32Array(Math.max(1, Math.round(seconds * sampleRate)))] };
}

/**
 * Decode only `startSec` to `endSec` of a track. Samples are placed by hand
 * because mediabunny's trimmed conversion rejects cuts that fall between two
 * samples ("Timestamps must be non-negative").
 */
export async function decodeAudioSpan(
  track: InputAudioTrack,
  startSec: number,
  endSec: number,
  signal?: AbortSignal,
): Promise<AudioSpan> {
  const { AudioBufferSink } = await import("mediabunny");
  let span: AudioSpan | null = null;
  for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(startSec, endSec)) {
    signal?.throwIfAborted();
    const { sampleRate, numberOfChannels } = buffer;
    const frames = Math.max(1, Math.round((endSec - startSec) * sampleRate));
    span ??= { sampleRate, channelData: Array.from({ length: numberOfChannels }, () => new Float32Array(frames)) };

    const offset = Math.round((timestamp - startSec) * sampleRate);
    const from = Math.max(0, -offset);
    const until = Math.min(buffer.length, frames - offset);
    if (until <= from) continue;
    for (const [channel, samples] of span.channelData.entries()) {
      samples.set(buffer.getChannelData(channel).subarray(from, until), offset + from);
    }
  }
  return span ?? silence(track.sampleRate, endSec - startSec);
}
