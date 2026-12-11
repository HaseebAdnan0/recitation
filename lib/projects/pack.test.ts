import { describe, expect, it } from "vitest";
import { migrateProject } from "@/lib/projects/migrate";
import { filesNeeded, packProject, unpackProject } from "@/lib/projects/pack";
import { PROJECT_VERSION, type StudioProject } from "@/lib/projects/types";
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
  config: { ...DEFAULT_CONFIG, backgrounds: bg ? [{ id: "clip", background: bg }] : [] },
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

  it("comes back the same with the files' URLs", () => {
    const original = project([source({})], background("blob:bg"));
    const { project: packed } = packProject("p", original);
    expect([...filesNeeded(packed).keys()]).toEqual(["local:p/src", "local:p/clip-background"]);
    const urls = new Map([
      ["local:p/src", "blob:audio"],
      ["local:p/clip-background", "blob:bg"],
    ]);
    expect(unpackProject(packed, urls)).toEqual({ ...original, version: PROJECT_VERSION });
  });
});

describe("migrateProject", () => {
  const segment = { id: "seg", sourceId: "src", verseKey: "3:1", surah: 3, ayah: 1, startMs: 0, endMs: 2000 };
  const old = (main: BackgroundAsset | null, segments: object[]) => {
    const { backgrounds, ...config } = DEFAULT_CONFIG;
    void backgrounds;
    return migrateProject({ ...project([source({})]), segments, config: { ...config, background: main } } as never);
  };
  const clips = ({ config }: StudioProject) =>
    config.backgrounds.map((clip) => [clip.background.url, clip.durationMs]);

  it("keeps a project's one background", () => {
    expect(clips(old(background("main"), [segment]))).toEqual([["main", undefined]]);
  });

  it("turns ayahs' own backgrounds into clips as long as the ayahs", () => {
    const own = { ...segment, background: background("own") };
    expect(clips(old(background("main"), [segment, own, own, segment]))).toEqual([
      ["main", 2000],
      ["own", 4000],
      ["main", 2000],
    ]);
  });
});
