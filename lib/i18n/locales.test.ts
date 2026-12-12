import { describe, expect, it } from "vitest";
import { resolveLocale } from "@/lib/i18n/locales";

describe("resolveLocale", () => {
  it("uses the chosen language before the browser's", () => {
    expect(resolveLocale("ur", "fr-FR,fr;q=0.9")).toBe("ur");
  });

  it("uses the best liked browser language the site has", () => {
    expect(resolveLocale(undefined, "de-DE,de;q=0.9,en;q=0.5,tr;q=0.8")).toBe("tr");
    expect(resolveLocale(undefined, "ar-EG")).toBe("ar");
  });

  it("falls back to English", () => {
    expect(resolveLocale(undefined, null)).toBe("en");
    expect(resolveLocale("xx", "de")).toBe("en");
    expect(resolveLocale("toString", "fr;q=0, *")).toBe("en");
  });
});
