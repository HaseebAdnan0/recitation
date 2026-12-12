import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { en, type Message, type MessageKey } from "@/lib/i18n/dictionaries/en";
import { LOCALES, type Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

const translatorFor = (locale: Locale) => createTranslator(locale, DICTIONARIES[locale]);
const locales = Object.keys(LOCALES) as Locale[];
const keys = Object.keys(en) as MessageKey[];

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort();
const otherForm = (message: Message) => (typeof message === "string" ? message : message.other);

describe("createTranslator", () => {
  it("fills in values and formats numbers", () => {
    expect(translatorFor("en")("signIn.sent", { email: "a@b.com", count: 15 })).toBe(
      "We sent a sign-in link to a@b.com. The link expires in 15 minutes.",
    );
    expect(translatorFor("en")("plans.minutes", { count: 1000 })).toContain("1,000 minutes");
    expect(translatorFor("tr")("plans.minutes", { count: 1000 })).toContain("1.000 dakika");
  });

  it("picks the plural form of the language", () => {
    expect(translatorFor("en")("plans.minutes", { count: 1 })).toContain("1 minute of");
    expect(translatorFor("ar")("plans.teamSeats", { count: 2 })).toBe("شخصان يتشاركان الباقة");
    expect(translatorFor("ar")("plans.teamSeats", { count: 5 })).toBe("5 أشخاص يتشاركون الباقة");
    expect(translatorFor("ar")("plans.teamSeats", { count: 20 })).toBe("20 شخصًا يتشاركون الباقة");
  });

  it("isolates text values in right-to-left languages only", () => {
    expect(translatorFor("ur")("menu.account", { name: "Ali" })).toContain("\u2068Ali\u2069");
    expect(translatorFor("fr")("menu.account", { name: "Ali" })).toBe("Compte : Ali");
  });

  it("puts elements into a message", () => {
    const link = createElement("a", { href: "/terms" }, "terms");
    const html = renderToStaticMarkup(
      translatorFor("en").rich("aboutSite.links", { privacy: "policy", terms: link, email: "a@b.com" }),
    );
    expect(html).toBe('Read the policy and <a href="/terms">terms</a>, or email a@b.com.');
  });
});

describe("dictionaries", () => {
  it.each(locales)("%s has every message with the same values as English", (locale) => {
    for (const key of keys) {
      const message = DICTIONARIES[locale][key];
      expect(otherForm(message).trim(), key).not.toBe("");
      expect(placeholders(otherForm(message)), key).toEqual(placeholders(otherForm(en[key])));
    }
  });
});
