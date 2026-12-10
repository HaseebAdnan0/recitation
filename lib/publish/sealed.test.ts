import { describe, expect, it } from "vitest";
import { seal, unseal } from "./sealed";

describe("sealed values", () => {
  it("opens with the same secret", () => {
    expect(unseal(seal({ id: "1" }, "secret"), "secret")).toEqual({ id: "1" });
  });

  it("stays shut with another secret", () => {
    expect(unseal(seal({ id: "1" }, "secret"), "other")).toBeNull();
  });

  it("rejects altered or short values", () => {
    const sealed = Buffer.from(seal({ id: "1" }, "secret"), "base64url");
    sealed[sealed.length - 1] ^= 1;
    expect(unseal(sealed.toString("base64url"), "secret")).toBeNull();
    expect(unseal("abc", "secret")).toBeNull();
  });
});
