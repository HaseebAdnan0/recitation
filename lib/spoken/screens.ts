import { buildScreens, type Screen } from "@/lib/render/screens";
import type { SpokenClips } from "@/lib/spoken/clips";
import type { Ayah, TimelineSegment } from "@/lib/types";

interface SpokenContent {
  segments: TimelineSegment[];
  ayahs: Map<string, Ayah>;
  translations: Map<string, string> | null;
  clips: SpokenClips;
}

/**
 * After each ayah's screens, the ayah again while its translation is read. An ayah in several
 * segments, whether cut or repeated, is read once after the last of them.
 */
export function withSpokenScreens(
  screens: Screen[],
  { segments, ayahs, translations, clips }: SpokenContent,
): Screen[] {
  const segmentById = new Map(segments.map((segment) => [segment.id, segment]));
  let first = 0;
  return screens.flatMap((screen, i) => {
    if (screens[i + 1]?.verseKey === screen.verseKey) return [screen];
    const opening = segmentById.get(screens[first].segmentId ?? "");
    const closing = segmentById.get(screen.segmentId ?? "");
    first = i + 1;
    const clip = clips.get(screen.verseKey);
    if (!clip || !opening || !closing) return [screen];

    const ayah = ayahs.get(screen.verseKey);
    const spoken = buildScreens([
      {
        timing: { verseKey: screen.verseKey, number: screen.number, startMs: 0, endMs: clip.durationMs },
        words: ayah?.words,
        end: ayah?.end,
        arabic: ayah?.arabic ?? screen.arabic,
        translation: translations?.get(screen.verseKey),
        fromWord: opening.startWord,
        toWord: closing.endWord,
        surah: closing.surah,
        sourceId: clip.sourceId,
        segmentId: closing.id,
        clipId: closing.clipId,
      },
    ]).map((part) => ({ ...part, isSpoken: true }));
    const looksTheSame =
      spoken[0].translation === screen.translation && spoken[0].arabicWords?.join(" ") === screen.arabicWords?.join(" ");
    spoken[0].continues = looksTheSame;
    return [screen, ...spoken];
  });
}
