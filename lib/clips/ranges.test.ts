import { describe, it, expect } from "vitest";
import { spanAllowed } from "./ranges";

const span = { startMs: 10_000, endMs: 40_000 };

describe("spanAllowed", () => {
  it("allows everything for the whole recording or no valid ranges", () => {
    expect(spanAllowed(span, "all", [{ startMs: 0, endMs: 1000 }])).toBe(true);
    expect(spanAllowed(span, "only", [])).toBe(true);
    expect(spanAllowed(span, "skip", [{ startMs: 5000, endMs: 5000 }])).toBe(true);
  });

  it("keeps only clips wholly inside a chosen part", () => {
    expect(spanAllowed(span, "only", [{ startMs: 0, endMs: 60_000 }])).toBe(true);
    expect(spanAllowed(span, "only", [{ startMs: 20_000, endMs: 60_000 }])).toBe(false);
  });

  it("drops clips that touch a skipped part", () => {
    expect(spanAllowed(span, "skip", [{ startMs: 35_000, endMs: 50_000 }])).toBe(false);
    expect(spanAllowed(span, "skip", [{ startMs: 40_000, endMs: 50_000 }])).toBe(true);
  });
});
