import { describe, expect, it } from "vitest";
import { avcCodecsFor, videoBitrate } from "@/lib/render/h264";
import type { AspectRatio, ExportResolution } from "@/lib/types";
import { resolveExportDimensions } from "@/lib/utils";

const sizeOf = (aspect: AspectRatio, resolution: ExportResolution) => {
  const { width, height } = resolveExportDimensions(aspect, resolution);
  return [width, height] as const;
};
const firstCodec = (aspect: AspectRatio, resolution: ExportResolution) => avcCodecsFor(...sizeOf(aspect, resolution))[0];

describe("avcCodecsFor", () => {
  it("keeps 1080p at level 4.0 and 1440p at 5.0 in every shape", () => {
    for (const aspect of ["16:9", "9:16", "1:1", "4:5"] as const) {
      expect(firstCodec(aspect, "1080p")).toBe("avc1.640028");
      expect(firstCodec(aspect, "1440p")).toBe(aspect === "1:1" ? "avc1.640028" : "avc1.640032");
    }
  });

  it("gives each 2160p shape the lowest level that allows it", () => {
    expect(firstCodec("16:9", "2160p")).toBe("avc1.640033");
    expect(firstCodec("9:16", "2160p")).toBe("avc1.640033");
    expect(firstCodec("4:5", "2160p")).toBe("avc1.640033");
    expect(firstCodec("1:1", "2160p")).toBe("avc1.640032");
  });

  it("has nothing for a frame past every level", () => {
    expect(avcCodecsFor(7680, 4320)).toEqual([]);
  });
});

describe("videoBitrate", () => {
  const megabits = (aspect: AspectRatio, resolution: ExportResolution) =>
    Math.round(videoBitrate(...sizeOf(aspect, resolution)) / 1e6);

  it("grows with the frame", () => {
    expect(megabits("16:9", "1080p")).toBe(6);
    expect(megabits("16:9", "1440p")).toBe(11);
    expect(megabits("16:9", "2160p")).toBe(25);
    expect(megabits("1:1", "2160p")).toBe(14);
  });
});
