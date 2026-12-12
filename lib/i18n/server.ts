// The visitor's language on the server. Reading it makes a page render for each request,
// so no cache can hold one visitor's language for another.

import { cookies, headers } from "next/headers";
import { cache } from "react";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { LOCALE_COOKIE, resolveLocale, type Locale } from "@/lib/i18n/locales";
import { createTranslator, type Translator } from "@/lib/i18n/translator";

export const getLocale = cache(async (): Promise<Locale> => {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  return resolveLocale(cookieStore.get(LOCALE_COOKIE)?.value, headerStore.get("accept-language"));
});

export const getTranslator = cache(async (): Promise<Translator> => {
  const locale = await getLocale();
  return createTranslator(locale, DICTIONARIES[locale]);
});
