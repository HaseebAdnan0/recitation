import { ar } from "@/lib/i18n/dictionaries/ar";
import { en, type Dictionary } from "@/lib/i18n/dictionaries/en";
import { fr } from "@/lib/i18n/dictionaries/fr";
import { id } from "@/lib/i18n/dictionaries/id";
import { tr } from "@/lib/i18n/dictionaries/tr";
import { ur } from "@/lib/i18n/dictionaries/ur";
import type { Locale } from "@/lib/i18n/locales";

/** Every language's text. Import on the server only: the browser is sent the one language it shows. */
export const DICTIONARIES: Record<Locale, Dictionary> = { en, ar, ur, id, tr, fr };
