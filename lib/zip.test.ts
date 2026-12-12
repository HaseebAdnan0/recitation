import { describe, expect, it } from "vitest";
import { crc32 } from "node:zlib";
import { zipFiles } from "@/lib/zip";

const END_RECORD_BYTES = 22;

describe("zipFiles", () => {
  it("lists every file where its bytes are", async () => {
    const entries = [
      { name: "001.png", data: new TextEncoder().encode("picture") },
      { name: "ar.srt", data: new TextEncoder().encode("النص") },
    ];
    const zip = Buffer.from(await zipFiles(entries).arrayBuffer());
    const end = zip.subarray(-END_RECORD_BYTES);
    expect(end.readUInt16LE(10)).toBe(entries.length);

    let central = end.readUInt32LE(16);
    for (const { name, data } of entries) {
      expect(zip.readUInt32LE(central)).toBe(0x02014b50);
      expect(zip.readUInt32LE(central + 16)).toBe(crc32(data));
      const nameLength = zip.readUInt16LE(central + 28);
      expect(zip.toString("utf8", central + 46, central + 46 + nameLength)).toBe(name);
      const start = zip.readUInt32LE(central + 42) + 30 + nameLength;
      expect(zip.subarray(start, start + data.length).equals(Buffer.from(data))).toBe(true);
      central += 46 + nameLength;
    }
  });
});
