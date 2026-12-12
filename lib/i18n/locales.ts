// The site's languages, and which one a visitor gets: safe to import from client and server.

export const LOCALES = {
  en: { name: "English", dir: "ltr" },
  ar: { name: "العربية", dir: "rtl" },
  ur: { name: "اردو", dir: "rtl" },
  id: { name: "Bahasa Indonesia", dir: "ltr" },
  tr: { name: "Türkçe", dir: "ltr" },
  fr: { name: "Français", dir: "ltr" },
} as const;

export type Locale = keyof typeof LOCALES;

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "ayahtv_locale";
export const LOCALE_COOKIE_SECONDS = 365 * 24 * 60 * 60;

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && Object.hasOwn(LOCALES, value);
}

/** The first of the browser's languages the site has, best liked first. */
function localeFromBrowser(acceptLanguage: string): Locale | undefined {
  return acceptLanguage
    .split(",")
    .map((entry) => {
      const [tag, ...options] = entry.trim().toLowerCase().split(";");
      const quality = options.map((option) => option.trim()).find((option) => option.startsWith("q="));
      return { language: tag.split("-")[0], quality: quality ? Number(quality.slice(2)) : 1 };
    })
    .filter(({ quality }) => quality > 0)
    .sort((a, b) => b.quality - a.quality)
    .map(({ language }) => language)
    .find(isLocale);
}

/** The language the visitor chose, else their browser's, else English. */
export function resolveLocale(chosen: string | undefined, acceptLanguage: string | null): Locale {
  if (isLocale(chosen)) return chosen;
  return localeFromBrowser(acceptLanguage ?? "") ?? DEFAULT_LOCALE;
}
