import type { SurahMeta } from "@/lib/types";
import { normalizeArabic } from "@/lib/utils";

const lettersOf = (text: string) => text.toLowerCase().replace(/[^a-z]/g, "");

/** Whether a surah's number or name, in English or Arabic, matches what was typed. */
export function matchesSurah({ number, nameSimple, nameEnglish, nameArabic }: SurahMeta, search: string): boolean {
  const typed = search.trim();
  if (!typed) return true;
  if (/^\d+$/.test(typed)) return String(number) === typed;
  const letters = lettersOf(typed);
  if (letters && (lettersOf(nameSimple).includes(letters) || lettersOf(nameEnglish).includes(letters))) return true;
  const arabic = normalizeArabic(typed);
  return arabic !== "" && normalizeArabic(nameArabic).includes(arabic);
}
