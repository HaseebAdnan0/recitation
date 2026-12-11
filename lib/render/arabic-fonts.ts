// ─────────────────────────────────────────────────────────────────────────
// The Quran fonts the video draws its Arabic in, and the text each one
// expects. Uthmani and Indo-Pak are one font each, served with the site. The
// mushaf script has one font per page of the printed Madinah mushaf, each
// holding that page's words as glyphs, so they load only for the pages shown.
// ─────────────────────────────────────────────────────────────────────────

import type { ArabicScript, ScriptText } from "@/lib/types";

/** Whatever text has no script of its own is drawn in this script. */
const FALLBACK_SCRIPT = "uthmani";

const SCRIPT_FONTS: Record<Exclude<ArabicScript, "mushaf">, { family: string; url: string }> = {
  uthmani: { family: "AyahTV Uthmani", url: "/fonts/quran/UthmanicHafs1Ver18.woff2" },
  indopak: { family: "AyahTV IndoPak", url: "/fonts/quran/indopak-nastaleeq-waqf-lazim-v4.2.1.woff2" },
};

const MUSHAF_FAMILY_PREFIX = "AyahTV Mushaf ";
const mushafPageUrl = (page: number) => `https://verses.quran.foundation/fonts/quran/hafs/v2/woff2/p${page}.woff2`;

/** The family for a script's whole-text fallback, for screens whose words are unknown. */
export function scriptFamily(script: ArabicScript): string {
  return SCRIPT_FONTS[script === "mushaf" ? FALLBACK_SCRIPT : script].family;
}

/** The Indo-Pak font has no ayah number in a circle, so its end signs are drawn in Uthmani. */
const END_SIGN_SCRIPT: Record<ArabicScript, ArabicScript> = { uthmani: "uthmani", indopak: "uthmani", mushaf: "mushaf" };

const writtenIn = (word: ScriptText, script: ArabicScript) => (word.isAyahEnd ? END_SIGN_SCRIPT[script] : script);

function wordFamily(word: ScriptText, script: ArabicScript): string {
  return script === "mushaf" ? `${MUSHAF_FAMILY_PREFIX}${word.mushafPage}` : scriptFamily(script);
}

function familyUrl(family: string): string | undefined {
  if (family.startsWith(MUSHAF_FAMILY_PREFIX)) return mushafPageUrl(Number(family.slice(MUSHAF_FAMILY_PREFIX.length)));
  return Object.values(SCRIPT_FONTS).find((font) => font.family === family)?.url;
}

/** The Arabic of a screen in one script: each word's text and the family to draw it in. */
export interface ScriptedArabic {
  arabicFamily: string;
  arabicWords?: string[];
  arabicFamilies?: string[];
}

/**
 * The words of a screen as `script` writes them. A word with no script text
 * keeps its plain Uthmani, drawn in the fallback font.
 */
export function scriptArabic(
  plainWords: string[] | undefined,
  scriptWords: Array<ScriptText | undefined> | undefined,
  script: ArabicScript,
): ScriptedArabic {
  const arabicFamily = scriptFamily(script);
  if (!plainWords || !scriptWords) return { arabicFamily, arabicWords: plainWords };
  const arabicWords = scriptWords.map((word, i) => (word ? word[writtenIn(word, script)] : plainWords[i] ?? ""));
  const arabicFamilies = scriptWords.map((word) =>
    word ? wordFamily(word, writtenIn(word, script)) : scriptFamily(FALLBACK_SCRIPT),
  );
  return { arabicFamily, arabicWords, arabicFamilies };
}

const loaded = new Map<string, Promise<void>>();

/** Load the Quran font families given, once each. Families that are not Quran fonts are left alone. */
export function loadArabicFamilies(families: Iterable<string>): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return Promise.resolve();
  const pending = [...new Set(families)].map((family) => {
    const url = familyUrl(family);
    if (!url) return Promise.resolve();
    const existing = loaded.get(family);
    if (existing) return existing;
    const load = new FontFace(family, `url(${url})`)
      .load()
      .then((face) => {
        document.fonts.add(face);
      })
      .catch(() => {
        loaded.delete(family);
      });
    loaded.set(family, load);
    return load;
  });
  return Promise.all(pending).then(() => undefined);
}
