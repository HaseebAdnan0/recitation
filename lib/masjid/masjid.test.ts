import { describe, expect, it } from "vitest";
import { endScreenText } from "@/lib/branding/branding";
import { masjidBranding, MASJID_NAME_MAX, readMasjid } from "@/lib/masjid/masjid";

const PNG = `data:image/png;base64,${btoa("\x89PNG\r\n\x1a\n0123456789")}`;

describe("readMasjid", () => {
  it("trims the names", () => {
    expect(readMasjid({ name: " Masjid Noor ", imam: " ", image: PNG })).toEqual({
      masjid: { name: "Masjid Noor", imam: "", image: PNG },
    });
  });

  it("refuses a missing or long name, and a file that is no logo", () => {
    expect(readMasjid({ name: " ", imam: "", image: PNG })).toHaveProperty("problem");
    expect(readMasjid({ name: "a".repeat(MASJID_NAME_MAX + 1), imam: "", image: PNG })).toHaveProperty("problem");
    expect(readMasjid({ name: "Masjid Noor", imam: "", image: "data:text/html;base64,AAAA" })).toHaveProperty("problem");
  });
});

describe("masjidBranding", () => {
  it("ends a video with the masjid and its imam", () => {
    const branding = masjidBranding({ name: "Masjid Noor", imam: "Imam Yusuf", image: PNG });
    expect(endScreenText(branding)).toEqual({ line: "Imam Yusuf", site: "Masjid Noor" });
  });
});
