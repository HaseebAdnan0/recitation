// The Qur'an's text and its phrase index, loaded once per server process: SERVER ONLY.

import { buildPassageIndex, type PassageIndex } from "@/lib/align/detect-passage";
import { getAllVerses } from "@/lib/quran/api";

let quranText: ReturnType<typeof getAllVerses> | null = null;
let passageIndex: Promise<PassageIndex> | null = null;

/** The whole Qur'an's text, fetched once per server process. */
export function getQuranText() {
  quranText ??= getAllVerses().catch((err) => {
    quranText = null;
    throw err;
  });
  return quranText;
}

/** The whole-Qur'an phrase index, built once per server process. */
export function getPassageIndex(): Promise<PassageIndex> {
  passageIndex ??= getQuranText()
    .then(buildPassageIndex)
    .catch((err) => {
      passageIndex = null;
      throw err;
    });
  return passageIndex;
}
