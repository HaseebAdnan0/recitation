// Cuts a library MP3 for transcription without re-encoding it: SERVER ONLY.

import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  Input,
  Mp3OutputFormat,
  Output,
} from "mediabunny";
import { pieceSpans } from "@/lib/align/pieces";
import type { AudioPiece } from "@/lib/align/transcribe";

/** Shorter than the browser's pieces, because these keep the recording's own bitrate. */
const MP3_PIECE_MS = 5 * 60 * 1000;

export interface CutRecording {
  durationMs: number;
  pieces: AudioPiece[];
}

async function cutSpan(sink: EncodedPacketSink, decoderConfig: AudioDecoderConfig, startMs: number, endMs: number) {
  const target = new BufferTarget();
  const output = new Output({ format: new Mp3OutputFormat({ xingHeader: false }), target });
  const source = new EncodedAudioPacketSource("mp3");
  output.addAudioTrack(source);
  await output.start();

  const first = (await sink.getPacket(startMs / 1000)) ?? (await sink.getFirstPacket());
  if (!first) throw new Error("The recording has no audio");
  for (let packet: typeof first | null = first; packet; packet = await sink.getNextPacket(packet)) {
    if (packet.timestamp * 1000 >= endMs) break;
    await source.add(packet.clone({ timestamp: packet.timestamp - first.timestamp }), { decoderConfig });
  }
  await output.finalize();
  if (!target.buffer) throw new Error("The recording could not be cut");
  return { audio: target.buffer, offsetMs: Math.max(0, Math.round(first.timestamp * 1000)) };
}

export async function cutMp3(file: Blob): Promise<CutRecording> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const durationMs = Math.round((await input.computeDuration()) * 1000);
    const track = await input.getPrimaryAudioTrack();
    const decoderConfig = await track?.getDecoderConfig();
    if (!track || !decoderConfig || track.codec !== "mp3") throw new Error("The recording is not an MP3");
    const sink = new EncodedPacketSink(track);
    const pieces: AudioPiece[] = [];
    for (const { startMs, endMs } of pieceSpans(durationMs, MP3_PIECE_MS)) {
      const { audio, offsetMs } = await cutSpan(sink, decoderConfig, startMs, endMs);
      pieces.push({ audio: new File([audio], `recitation-${pieces.length + 1}.mp3`, { type: "audio/mpeg" }), offsetMs });
    }
    return { durationMs, pieces };
  } finally {
    input.dispose();
  }
}
