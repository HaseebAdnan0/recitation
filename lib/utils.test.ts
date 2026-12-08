import { describe, expect, it } from "vitest";
import { formatTimestamp, parseTimestamp } from "./utils";

describe("timestamps", () => {
  it("shows hundredths and carries rounding into the minutes", () => {
    expect(formatTimestamp(278097)).toBe("4:38.10");
    expect(formatTimestamp(59999)).toBe("1:00.00");
    expect(formatTimestamp(3_600_050)).toBe("1:00:00.05");
  });

  it("reads them back", () => {
    expect(parseTimestamp("4:38.10")).toBe(278100);
    expect(parseTimestamp("1:00:00.05")).toBe(3_600_050);
    expect(parseTimestamp("12.5")).toBe(12500);
  });

  it("rejects anything else", () => {
    for (const bad of ["", "abc", "1:", "-3", "1:75"]) expect(parseTimestamp(bad)).toBeNull();
  });
});
