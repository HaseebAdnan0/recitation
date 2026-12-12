import { describe, expect, it } from "vitest";
import { readDecision, readNewApproval } from "@/lib/approval/types";

describe("readNewApproval", () => {
  const input = {
    title: " Noor, January ",
    month: "2027-01",
    startsAt: "2026-12-31T19:00:00.000Z",
    endsAt: "2027-01-31T19:00:00.000Z",
  };

  it("takes a month in the owner's time zone", () => {
    expect(readNewApproval(input)).toEqual({
      title: "Noor, January",
      startsAt: input.startsAt,
      endsAt: input.endsAt,
    });
  });

  it("refuses times outside the month, so a link never shows more", () => {
    expect(readNewApproval({ ...input, startsAt: "2020-01-01T00:00:00.000Z" })).toBeNull();
    expect(readNewApproval({ ...input, endsAt: "2030-01-01T00:00:00.000Z" })).toBeNull();
    expect(readNewApproval({ ...input, endsAt: "junk" })).toBeNull();
  });

  it("refuses junk", () => {
    for (const junk of [null, "text", { ...input, month: "2027-13" }, { ...input, title: " " }]) {
      expect(readNewApproval(junk)).toBeNull();
    }
  });
});

describe("readDecision", () => {
  const input = { itemId: "item", author: "Amina", decision: "approved", comment: "" };

  it("needs a comment only when asking for changes", () => {
    expect(readDecision(input)).toEqual(input);
    expect(readDecision({ ...input, decision: "changes" })).toBeNull();
    expect(readDecision({ ...input, decision: "changes", comment: " Slower " })).toMatchObject({ comment: "Slower" });
  });

  it("refuses a missing name, an unknown decision and a long comment", () => {
    expect(readDecision({ ...input, author: " " })).toBeNull();
    expect(readDecision({ ...input, decision: "posted" })).toBeNull();
    expect(readDecision({ ...input, comment: "a".repeat(1001) })).toBeNull();
    expect(readDecision(null)).toBeNull();
  });
});
