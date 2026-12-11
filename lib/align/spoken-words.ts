// ─────────────────────────────────────────────────────────────────────────
// Which Qur'an word each heard word is, in the order they were said. Unlike
// verse timings, which hold one time per word, this follows a reciter who
// stops, goes back a few words and carries on. Pure + unit-testable.
//
// The best path through the ayahs' words is found with dynamic programming:
// each heard word normally moves on by one Qur'an word, but may skip some or
// go back to any earlier one.
// ─────────────────────────────────────────────────────────────────────────

import { tokenScore } from "@/lib/align/sequence-align";
import type { AlignmentWord, SpokenWord } from "@/lib/types";
import { normalizeArabic, tokenizeArabic } from "@/lib/utils";

const SKIP_PENALTY = -1;
/** Low enough that repeating a single word counts as going back. */
const GO_BACK_PENALTY = -2;

const NEXT = 0;
const SKIP = 1;
const UNHEARD = 2;
const GO_BACK = 3;

interface QuranWord {
  verseKey: string;
  position: number;
  token: string;
}

function quranWords(ayahs: Array<{ verseKey: string; arabic: string }>): QuranWord[] {
  return ayahs.flatMap(({ verseKey, arabic }) =>
    tokenizeArabic(arabic).map((token, i) => ({ verseKey, position: i + 1, token })),
  );
}

/** Follow a reciter through `ayahs`. Heard words that match nothing are left out. */
export function followReciter(ayahs: Array<{ verseKey: string; arabic: string }>, heard: AlignmentWord[]): SpokenWord[] {
  const words = quranWords(ayahs);
  const tokens = heard.map(({ text }) => normalizeArabic(text));
  const cols = words.length + 1;
  // score[j][i]: best score when heard word j was followed by Qur'an word i.
  const score = new Float32Array((tokens.length + 1) * cols);
  const move = new Uint8Array(score.length);
  const cameFrom = new Int32Array(score.length);
  for (let i = 1; i < cols; i++) {
    score[i] = i * SKIP_PENALTY;
    move[i] = SKIP;
  }

  for (let j = 1; j <= tokens.length; j++) {
    const row = j * cols;
    const before = row - cols;
    score[row] = score[before] + SKIP_PENALTY;
    move[row] = UNHEARD;

    const bestAfter = new Int32Array(cols);
    bestAfter[cols - 1] = cols - 1;
    for (let i = cols - 2; i >= 0; i--) {
      bestAfter[i] = score[before + i] > score[before + bestAfter[i + 1]] ? i : bestAfter[i + 1];
    }

    for (let i = 1; i < cols; i++) {
      const match = tokenScore(tokens[j - 1], words[i - 1].token);
      const options: Array<[kind: number, value: number]> = [
        [NEXT, score[before + i - 1] + match],
        [SKIP, score[row + i - 1] + SKIP_PENALTY],
        [GO_BACK, match > 0 ? score[before + bestAfter[i]] + match + GO_BACK_PENALTY : -Infinity],
        [UNHEARD, score[before + i] + SKIP_PENALTY],
      ];
      const [kind, value] = options.reduce((best, option) => (option[1] > best[1] ? option : best));
      score[row + i] = value;
      move[row + i] = kind;
      cameFrom[row + i] = bestAfter[i];
    }
  }

  const lastRow = tokens.length * cols;
  let i = 0;
  for (let end = 1; end < cols; end++) if (score[lastRow + end] >= score[lastRow + i]) i = end;

  const spoken: SpokenWord[] = [];
  let j = tokens.length;
  while (j > 0 && i >= 0) {
    const at = j * cols + i;
    const kind = move[at];
    if (kind === SKIP) {
      i--;
      continue;
    }
    if (kind !== UNHEARD) {
      const { verseKey, position, token } = words[i - 1];
      if (tokenScore(tokens[j - 1], token) > 0) {
        spoken.push([verseKey, position, heard[j - 1].startMs, heard[j - 1].endMs]);
      }
      i = kind === GO_BACK ? cameFrom[at] : i - 1;
    }
    j--;
  }
  return spoken.reverse();
}
