import { describe, expect, it } from "vitest";
import { filesNeeded, packProject, unpackProject } from "@/lib/projects/pack";
import type { StudioProject } from "@/lib/projects/types";
import { DEFAULT_CONFIG } from "@/lib/store";
import type { BackgroundAsset, StudioSource } from "@/lib/types";

const source = (patch: Partial<StudioSource>): StudioSource => ({
  id: "src",
  kind: "custom",
  url: "blob:audio",
  name: "audio.mp3",
  availableTimings: [],
  ...patch,
});
const background = (url: string): BackgroundAsset => ({
  id: "bg",
  source: "upload",
  type: "video",
  previewImage: url,
  url,
  width: 0,
  height: 0,
});
const project = (sources: StudioSource[], bg: BackgroundAsset | null = null): StudioProject => ({
  surahNumber: 3,
  selectedAyahs: [],
  startWord: null,
  endWord: null,
  segments: [],
  sources: Object.fromEntries(sources.map((s) => [s.id, s])),
  config: { ...DEFAULT_CONFIG, background: bg },
});

describe("packProject", () => {
  it("points a downloaded recording back at its own address", () => {
    const { project: packed, files } = packProject("p", project([source({ remoteUrl: "/api/proxy?url=x" })]));
    expect(packed.sources.src.url).toBe("/api/proxy?url=x");
    expect(files.size).toBe(0);
  });

  it("keeps a file used as both audio and background once", () => {
    const { files } = packProject("p", project([source({ url: "blob:video" })], background("blob:video")));
    expect([...files]).toEqual([["local:p/src", "blob:video"]]);
  });

  it("keeps the files of ayahs' own backgrounds", () => {
    const segment = { id: "seg", sourceId: "src", verseKey: "3:1", surah: 3, ayah: 1, startMs: 0, endMs: 1 };
    const original = { ...project([source({})]), segments: [{ ...segment, background: background("blob:own") }] };
    const { project: packed, files } = packProject("p", original);
    expect([...files.keys()]).toEqual(["local:p/src", "local:p/seg-background"]);
    expect(unpackProject(packed, files)).toEqual(original);
  });

  it("comes back the same with the files' URLs", () => {
    const original = project([source({})], background("blob:bg"));
    const { project: packed } = packProject("p", original);
    expect([...filesNeeded(packed).keys()]).toEqual(["local:p/src", "local:p/background"]);
    const urls = new Map([
      ["local:p/src", "blob:audio"],
      ["local:p/background", "blob:bg"],
    ]);
    expect(unpackProject(packed, urls)).toEqual(original);
  });
});
