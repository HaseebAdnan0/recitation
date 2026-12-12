import { AYAHTV_BRANDING, type Branding } from "@/lib/branding/branding";
import type { StudioProject } from "@/lib/projects/types";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG, useStudio } from "@/lib/store";

const studio = () => useStudio.getState();

describe("undo", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    studio().reset();
  });

  it("goes back through ten style changes and forward again", () => {
    for (let i = 1; i <= 10; i++) {
      vi.advanceTimersByTime(1000);
      studio().updateConfig({ arabicSize: 72 + i });
    }
    for (let i = 0; i < 10; i++) studio().undo();
    expect(studio().config.arabicSize).toBe(72);
    for (let i = 0; i < 10; i++) studio().redo();
    expect(studio().config.arabicSize).toBe(82);
  });

  it("counts one drag of a slider as one change", () => {
    for (const shadowBlur of [11, 12, 13]) {
      vi.advanceTimersByTime(100);
      studio().updateConfig({ shadowBlur });
    }
    studio().updateConfig({ textColor: "#000000" });
    studio().undo();
    expect(studio().config).toMatchObject({ shadowBlur: 13, textColor: "#ffffff" });
    studio().undo();
    expect(studio().config.shadowBlur).toBe(10);
  });

  it("does not bring back another reciter's settings", () => {
    studio().updateConfig({ arabicSize: 90 });
    studio().updateConfig({ reciterId: 99 });
    studio().undo();
    expect(studio().config.reciterId).toBe(99);
  });
});

describe("branding", () => {
  const kit: Branding = { ...AYAHTV_BRANDING, logo: "none", endSite: "@me" };
  const saved = (branding?: unknown) =>
    ({ surahNumber: 1, selectedAyahs: [], startWord: null, endWord: null, sources: {}, segments: [], config: { ...DEFAULT_CONFIG, branding } }) as StudioProject;

  it("starts new projects with the account's, even when it loads late", () => {
    studio().setBrandKit(null);
    studio().reset();
    expect(studio().config.branding).toBeUndefined();
    studio().setBrandKit(kit);
    expect(studio().config.branding).toEqual(kit);
    studio().updateConfig({ branding: null });
    studio().beginSurah(112);
    expect(studio().config.branding).toEqual(kit);
  });

  it("keeps a saved project's own, and AyahTV's for projects from before", () => {
    studio().setBrandKit(null);
    studio().openProject("old", saved());
    studio().setBrandKit(kit);
    expect(studio().config.branding).toBeNull();
    studio().openProject("new", saved({ ...kit, corner: "top-left" }));
    expect(studio().config.branding?.corner).toBe("top-left");
    studio().openProject("broken", saved({ logo: "own", image: "https://example.com/x.png" }));
    expect(studio().config.branding).toBeNull();
  });

  it("can be undone", () => {
    studio().openProject("p", saved());
    studio().updateConfig({ branding: kit });
    studio().undo();
    expect(studio().config.branding).toBeNull();
  });
});
