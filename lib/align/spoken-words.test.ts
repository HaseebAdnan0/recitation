import { describe, expect, it } from "vitest";
import { followReciter } from "@/lib/align/spoken-words";

const ayahs = [
  { verseKey: "3:135", arabic: "فعلوا وهم يعلمون" },
  { verseKey: "3:136", arabic: "أولئك جزاؤهم مغفرة من ربهم" },
];
const hear = (text: string) => text.split(" ").map((word, i) => ({ text: word, startMs: i * 100, endMs: i * 100 + 100 }));
const follow = (text: string) =>
  followReciter(ayahs, hear(text)).map(([verseKey, position]) => `${verseKey.slice(-1)}.${position}`);

describe("followReciter", () => {
  it("follows a plain recitation across ayahs", () => {
    expect(follow("فعلوا وهم يعلمون أولئك جزاؤهم")).toEqual(["5.1", "5.2", "5.3", "6.1", "6.2"]);
  });

  it("follows a reciter who goes back to repeat one word", () => {
    expect(follow("وهم يعلمون أولئك أولئك جزاؤهم مغفرة")).toEqual(["5.2", "5.3", "6.1", "6.1", "6.2", "6.3"]);
  });

  it("follows a repeat of several words", () => {
    expect(follow("أولئك جزاؤهم مغفرة جزاؤهم مغفرة من ربهم")).toEqual(["6.1", "6.2", "6.3", "6.2", "6.3", "6.4", "6.5"]);
  });

  it("leaves out words that are not in the ayahs", () => {
    expect(follow("فعلوا وهم يعلمون الله أكبر")).toEqual(["5.1", "5.2", "5.3"]);
  });
});
