import { describe, expect, it } from "vitest";
import { readEmail, readSeatId } from "@/lib/team/types";

describe("readEmail", () => {
  it("matches how accounts store addresses", () => {
    expect(readEmail(" Amina@Example.COM ")).toBe("amina@example.com");
  });

  it.each([null, 5, "", "amina", "a@b", "a@b.com, c@d.com", "a b@c.com", "a@b.com\nBcc: c@d.com", "amína@example.com"])(
    "refuses %j",
    (value) => expect(readEmail(value)).toBeNull(),
  );
});

describe("readSeatId", () => {
  it("takes whole numbers only", () => {
    expect(readSeatId("12")).toBe(12);
    for (const value of ["", "-1", "1.5", "1 OR 1", "99999999999999999999"]) expect(readSeatId(value)).toBeNull();
  });
});
