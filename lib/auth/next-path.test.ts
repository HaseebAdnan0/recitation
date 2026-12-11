import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/auth/next-path";

describe("safeNextPath", () => {
  it("keeps pages of this site", () => {
    expect(safeNextPath("/studio")).toBe("/studio");
  });

  it.each(["//evil.com", "/\\evil.com", "https://evil.com", "/studio?x=1", null])("sends %s home", (value) => {
    expect(safeNextPath(value)).toBe("/");
  });
});
