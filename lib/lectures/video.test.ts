import { describe, expect, it } from "vitest";
import type { LectureCaption } from "@/lib/lectures/captions";
import { captionScreens } from "@/lib/lectures/video";

const library = {
  ayahs: new Map([
    [112, [{ number: 1, verseKey: "112:1", arabic: "قُلْ هُوَ", words: [{ position: 1, textUthmani: "قُلْ" }, { position: 2, textUthmani: "هُوَ" }] }]],
  ]),
  translations: new Map([[112, new Map([[1, "Say, He"]])]]),
};
const captions: LectureCaption[] = [
  { id: "1", startMs: 1000, endMs: 2000, text: "قال", translation: "He said" },
  { id: "2", startMs: 2000, endMs: 3000, text: "كل هو", quote: { verseKey: "112:1", fromWord: 1, toWord: 2 } },
];

describe("captionScreens", () => {
  it("covers the talk, with the verified ayah and labelled machine translation", () => {
    const screens = captionScreens(captions, "translated", library, 4000);
    expect(screens.map(({ startMs, endMs }) => [startMs, endMs])).toEqual([[0, 1000], [1000, 2000], [2000, 3000], [3000, 4000]]);
    expect(screens[1].content).toMatchObject({ arabic: "قال", translation: "He said", reference: "Machine translation" });
    expect(screens[2].content).toMatchObject({ arabic: "قُلْ هُوَ", translation: "Say, He", reference: "Al-Ikhlas 112:1" });
  });
});
