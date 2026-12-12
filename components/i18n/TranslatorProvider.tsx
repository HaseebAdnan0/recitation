"use client";

import { createContext, useContext, useMemo } from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";
import type { Locale } from "@/lib/i18n/locales";
import { createTranslator, type Translator } from "@/lib/i18n/translator";

const TranslatorContext = createContext<Translator | null>(null);

/** Gives client components the visitor's language. */
export function TranslatorProvider({
  locale,
  dictionary,
  children,
}: {
  locale: Locale;
  dictionary: Dictionary;
  children: React.ReactNode;
}) {
  const translator = useMemo(() => createTranslator(locale, dictionary), [locale, dictionary]);
  return <TranslatorContext.Provider value={translator}>{children}</TranslatorContext.Provider>;
}

export function useTranslator(): Translator {
  const translator = useContext(TranslatorContext);
  if (!translator) throw new Error("useTranslator must be used within a TranslatorProvider");
  return translator;
}
