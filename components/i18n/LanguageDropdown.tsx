"use client";

import { useRouter } from "next/navigation";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { Dropdown } from "@/components/ui/Dropdown";
import { LOCALE_COOKIE, LOCALE_COOKIE_SECONDS, LOCALES, type Locale } from "@/lib/i18n/locales";

const OPTIONS = (Object.keys(LOCALES) as Locale[]).map((locale) => ({ value: locale, label: LOCALES[locale].name }));

function rememberLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${LOCALE_COOKIE_SECONDS}; samesite=lax`;
}

/** Changes the language of the whole site, each language under its own name. */
export function LanguageDropdown({ side, className }: { side?: "top" | "bottom"; className?: string }) {
  const t = useTranslator();
  const router = useRouter();

  function choose(locale: Locale) {
    rememberLocale(locale);
    router.refresh();
  }

  return (
    <Dropdown
      label={t("common.language")}
      options={OPTIONS}
      value={t.locale}
      onChange={choose}
      side={side}
      className={className}
    />
  );
}
