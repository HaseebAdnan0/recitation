import { describe, expect, it } from "vitest";
import { librarySource, sharedLibraryPath } from "@/lib/library/source";

describe("library source", () => {
  it("shows the archive unless the address asks for shared recitations", () => {
    expect(librarySource(null)).toBe("archive");
    expect(librarySource("unknown")).toBe("archive");
    expect(librarySource("shared")).toBe("shared");
  });

  it("links to one shared recitation inside the library", () => {
    expect(sharedLibraryPath({ recitation: "abc" })).toBe("/?from=shared&recitation=abc#library");
  });
});
