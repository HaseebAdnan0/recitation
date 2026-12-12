import { describe, expect, it } from "vitest";
import { COMMENT_MAX, readComment, readUpload } from "@/lib/review/types";

describe("readComment", () => {
  const valid = { author: " Amina ", text: " Nice ", atMs: 1500 };

  it("trims the words and keeps only known fields", () => {
    expect(readComment({ ...valid, id: 7 })).toEqual({ author: "Amina", text: "Nice", atMs: 1500 });
  });

  it.each([
    null,
    "text",
    {},
    { ...valid, author: "" },
    { ...valid, text: "   " },
    { ...valid, text: "a".repeat(COMMENT_MAX + 1) },
    { ...valid, atMs: -1 },
    { ...valid, atMs: 1.5 },
    { ...valid, atMs: "5" },
    { ...valid, atMs: Number.MAX_SAFE_INTEGER },
  ])("refuses %j", (body) => expect(readComment(body)).toBeNull());
});

describe("readUpload", () => {
  it("needs a title and a size", () => {
    expect(readUpload({ title: " A ", bytes: 5 })).toEqual({ title: "A", bytes: 5 });
    for (const body of [null, {}, { title: "A" }, { title: "A", bytes: 0 }, { title: "", bytes: 5 }]) {
      expect(readUpload(body)).toBeNull();
    }
  });
});
