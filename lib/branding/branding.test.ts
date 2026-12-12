import { describe, expect, it } from "vitest";
import { AYAHTV_BRANDING, endScreenText, LOGO_MAX_BYTES, readBranding, type Branding } from "@/lib/branding/branding";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const dataUrl = (type: string, bytes: number[], size = 32) => {
  const file = Buffer.alloc(size);
  file.set(bytes);
  return `data:${type};base64,${file.toString("base64")}`;
};
const png = dataUrl("image/png", PNG_SIGNATURE);
const own = (patch: Partial<Record<keyof Branding, unknown>> = {}) => ({
  ...AYAHTV_BRANDING,
  logo: "own",
  image: png,
  ...patch,
});
const problemWith = (value: unknown) => {
  const read = readBranding(value);
  return "problem" in read ? read.problem : null;
};

describe("readBranding", () => {
  it("accepts each kind of image", () => {
    expect(problemWith(own())).toBeNull();
    expect(problemWith(own({ image: dataUrl("image/jpeg", [0xff, 0xd8, 0xff]) }))).toBeNull();
    expect(problemWith(own({ image: dataUrl("image/webp", [...Buffer.from("RIFF0000WEBP")]) }))).toBeNull();
  });

  it("rejects SVG, addresses and files that are not what they say", () => {
    expect(problemWith(own({ image: dataUrl("image/svg+xml", [...Buffer.from("<svg/>")]) }))).toMatch(/PNG, JPG or WebP/);
    expect(problemWith(own({ image: dataUrl("image/png", [...Buffer.from("<svg/>")]) }))).toMatch(/PNG, JPG or WebP/);
    expect(problemWith(own({ image: "https://example.com/logo.png" }))).toMatch(/PNG, JPG or WebP/);
  });

  it("limits the logo to its exact size", () => {
    expect(problemWith(own({ image: dataUrl("image/png", PNG_SIGNATURE, LOGO_MAX_BYTES) }))).toBeNull();
    expect(problemWith(own({ image: dataUrl("image/png", PNG_SIGNATURE, LOGO_MAX_BYTES + 1) }))).toMatch(/too big/);
    expect(problemWith(own({ image: "x".repeat(LOGO_MAX_BYTES * 3) }))).toMatch(/too big/);
  });

  it("needs an image only for the user's own logo", () => {
    expect(problemWith(own({ image: null }))).not.toBeNull();
    expect(problemWith(own({ logo: "none", image: null }))).toBeNull();
  });

  it("rejects long text, unknown choices and junk", () => {
    expect(problemWith(own({ endLine: "a".repeat(61) }))).toMatch(/60/);
    expect(problemWith(own({ endSite: "a".repeat(41) }))).toMatch(/40/);
    expect(problemWith(own({ corner: "middle" }))).not.toBeNull();
    for (const junk of [null, undefined, "text", 4, []]) expect(problemWith(junk)).not.toBeNull();
  });

  it("keeps only known fields, trimmed", () => {
    expect(readBranding(own({ endSite: " @me " , extra: 1 } as never))).toEqual({ branding: own({ endSite: "@me" }) });
  });
});

describe("endScreenText", () => {
  it("is AyahTV's beside its logo until changed", () => {
    expect(endScreenText(AYAHTV_BRANDING)).toEqual({ line: "Make Quran videos like this", site: "ayahtv.com" });
    expect(endScreenText({ ...AYAHTV_BRANDING, endSite: "@me" }).site).toBe("@me");
  });

  it("never names AyahTV on a video without its logo", () => {
    expect(endScreenText({ ...AYAHTV_BRANDING, logo: "none" })).toEqual({ line: "", site: "" });
  });
});
