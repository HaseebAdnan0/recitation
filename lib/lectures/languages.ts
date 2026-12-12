// The languages a talk can be in. Safe to import from client and server.

/** Each is supported, and followed when mixed, by AssemblyAI-STT-3.7. */
export const LECTURE_LANGUAGES = ["ar", "en", "ur"] as const;

export type LectureLanguage = (typeof LECTURE_LANGUAGES)[number];

/** Letters Urdu adds to the Arabic alphabet, or writes with another character. */
const URDU_LETTER = /[ٹڈڑںےگچپژکیہھۃۓ]/u;
const ARABIC_SCRIPT = /\p{Script=Arabic}/u;
const LATIN_SCRIPT = /\p{Script=Latin}/u;

function languageOfWord(word: string): LectureLanguage | null {
  if (URDU_LETTER.test(word)) return "ur";
  if (ARABIC_SCRIPT.test(word)) return "ar";
  return LATIN_SCRIPT.test(word) ? "en" : null;
}

/** The language most of a text is in. Any clearly Urdu word makes the Arabic letters around it Urdu. */
export function languageOf(text: string): LectureLanguage {
  const words = text.split(/\s+/).map(languageOfWord);
  const count = (language: LectureLanguage) => words.filter((word) => word === language).length;
  const english = count("en");
  if (english >= count("ar") + count("ur")) return "en";
  return count("ur") > 0 ? "ur" : "ar";
}

/** Whether every word is English, so there is nothing to translate. */
export function isAllEnglish(text: string): boolean {
  return text.split(/\s+/).every((word) => (languageOfWord(word) ?? "en") === "en");
}
