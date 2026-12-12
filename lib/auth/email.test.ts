import { describe, expect, it } from "vitest";
import { isValidEmail } from "@/lib/auth/email";

describe("isValidEmail", () => {
  it.each(["a@gmail.com", "First.Last+tag@mail.example.co.uk", "o'neil_1@xn--gmal-nza.com"])("accepts %s", (email) => {
    expect(isValidEmail(email)).toBe(true);
  });

  it.each([
    ["an accent in the domain", "victim@gmaíl.com"],
    ["an accent in the name", "víctim@gmail.com"],
    ["a full-width letter", "ｖictim@gmail.com"],
    ["a zero-width space", "victim​@gmail.com"],
    ["a control character", "victim\u0000@gmail.com"],
    ["a second address", "a@evil.com,victim@gmail.com"],
    ["a space", "vic tim@gmail.com"],
    ["no top-level domain", "victim@gmail"],
    ["too many characters", `${"a".repeat(250)}@gmail.com`],
  ])("refuses %s", (_, email) => {
    expect(isValidEmail(email)).toBe(false);
  });
});
