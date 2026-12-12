// ─────────────────────────────────────────────────────────────────────────
// ProRes 4444, the movie format video editors read transparency from. No
// browser encodes it, so ffmpeg.wasm does. Every ProRes frame stands alone, so
// a picture that stays on screen is encoded once and written again each frame.
// ─────────────────────────────────────────────────────────────────────────

import { getFfmpeg } from "@/lib/render/ffmpeg";

const INPUT_FILE = "pictures.rgba";
const OUTPUT_FILE = "frames.prores";
const PRORES_4444 = "ap4h";
const ENCODE_FAILED = "Making the movie failed. Export the images instead.";

const BT709 = { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: false } as const;

/** Cut ffmpeg's output into frames. Each starts with its own length. */
export function splitProresFrames(stream: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer>[] {
  const view = new DataView(stream.buffer, stream.byteOffset, stream.byteLength);
  const frames: Uint8Array<ArrayBuffer>[] = [];
  for (let offset = 0; offset < stream.length; ) {
    const size = view.getUint32(offset);
    if (size === 0 || offset + size > stream.length) throw new Error(ENCODE_FAILED);
    frames.push(stream.slice(offset, offset + size));
    offset += size;
  }
  return frames;
}

export interface ProresEncoder {
  /** Encode RGBA pictures, one frame each. */
  encode: (pictures: Uint8ClampedArray[]) => Promise<Uint8Array<ArrayBuffer>[]>;
}

export async function openProresEncoder(width: number, height: number): Promise<ProresEncoder> {
  const ffmpeg = await getFfmpeg();
  return {
    encode: async (pictures) => {
      const pixels = new Uint8Array(pictures.length * width * height * 4);
      pictures.forEach((picture, i) => pixels.set(picture, i * width * height * 4));
      await ffmpeg.writeFile(INPUT_FILE, pixels);
      const exitCode = await ffmpeg.exec([
        ...["-f", "rawvideo", "-pixel_format", "rgba", "-video_size", `${width}x${height}`, "-i", INPUT_FILE],
        ...["-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuva444p10le"],
        ...["-c:v", "prores_ks", "-profile:v", "4444", "-alpha_bits", "16", "-vendor", "apl0"],
        ...["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"],
        ...["-f", "rawvideo", OUTPUT_FILE],
      ]);
      await ffmpeg.deleteFile(INPUT_FILE);
      if (exitCode !== 0) throw new Error(ENCODE_FAILED);
      const stream = await ffmpeg.readFile(OUTPUT_FILE);
      await ffmpeg.deleteFile(OUTPUT_FILE);
      const frames = splitProresFrames(stream as Uint8Array<ArrayBuffer>);
      if (frames.length !== pictures.length) throw new Error(ENCODE_FAILED);
      return frames;
    },
  };
}

/** Write encoded frames as a constant frame rate MOV, the kind editors expect. */
export async function writeProresMovie(
  writable: FileSystemWritableFileStream,
  runs: AsyncIterable<{ data: Uint8Array; repeats: number }>,
  { width, height, fps }: { width: number; height: number; fps: number },
): Promise<void> {
  const { EncodedPacket, EncodedVideoPacketSource, MovOutputFormat, Output, StreamTarget } = await import("mediabunny");
  const output = new Output({
    format: new MovOutputFormat({ fastStart: false }),
    target: new StreamTarget(writable, { chunked: true }),
  });
  const source = new EncodedVideoPacketSource("prores");
  output.addVideoTrack(source, { frameRate: fps });
  const decoderConfig = { codec: PRORES_4444, codedWidth: width, codedHeight: height, colorSpace: BT709 };
  try {
    await output.start();
    let frame = 0;
    for await (const { data, repeats } of runs) {
      for (let i = 0; i < repeats; i++, frame++) {
        await source.add(new EncodedPacket(data, "key", frame / fps, 1 / fps), { decoderConfig });
      }
    }
    await output.finalize();
  } catch (err) {
    await output.cancel();
    throw err;
  }
}
