import { ALL_FORMATS, BlobSource, Input } from "mediabunny";

/** Total length of some audio, measured from the files themselves. */
export async function audioSeconds(files: Blob[]): Promise<number> {
  let total = 0;
  for (const file of files) {
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    try {
      total += await input.computeDuration();
    } finally {
      input.dispose();
    }
  }
  return total;
}
