import { describe, expect, it } from "vitest";
import { ownerData, readOwner } from "@/lib/billing/owner";

describe("readOwner", () => {
  it("reads the user a purchase was signed for", () => {
    expect(readOwner(ownerData(42, "key"), "key")).toBe(42);
  });

  it("refuses another user's id, another key and missing data", () => {
    const { signature } = ownerData(42, "key");
    expect(readOwner({ user_id: "43", signature }, "key")).toBeNull();
    expect(readOwner(ownerData(42, "other"), "key")).toBeNull();
    expect(readOwner({ user_id: "42" }, "key")).toBeNull();
    expect(readOwner(null, "key")).toBeNull();
  });
});
