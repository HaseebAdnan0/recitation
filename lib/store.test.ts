import { beforeEach, describe, expect, it, vi } from "vitest";
import { useStudio } from "@/lib/store";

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
