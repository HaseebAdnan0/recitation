import { chooseBackgrounds, loadBackgroundLibrary } from "@/lib/background-library";
import { nextSegmentId } from "@/lib/clips/to-segments";
import { masjidBranding, type Masjid } from "@/lib/masjid/masjid";
import type { AspectRatio, AudioFadeConfig, BackgroundAsset, StudioConfig } from "@/lib/types";

/** Outside the recited words, so a takbir right after the last ayah fades away. */
const FADES: AudioFadeConfig = {
  fadeIn: { durationMs: 250, overlapMs: 0 },
  fadeOut: { durationMs: 500, overlapMs: 0 },
};
/** Played one after another behind a clip with no video of its own. */
const BACKGROUND_COUNT = 4;

/** The settings that make a clip the masjid's own. */
export type MasjidLook = Pick<StudioConfig, "aspectRatio" | "branding" | "backgrounds" | "fades" | "showEndScreen">;

/** The masjid's branding over the recording's own video, or over mosques when it has none. */
export async function masjidLook(
  masjid: Masjid,
  aspectRatio: AspectRatio,
  recordingVideo: BackgroundAsset | null,
): Promise<MasjidLook> {
  const backgrounds = recordingVideo
    ? [recordingVideo]
    : chooseBackgrounds(await loadBackgroundLibrary(), { type: "video", category: "mosque", aspectRatio }).slice(0, BACKGROUND_COUNT);
  return {
    aspectRatio,
    branding: masjidBranding(masjid),
    backgrounds: backgrounds.map((background) => ({ id: nextSegmentId("bg"), background })),
    fades: FADES,
    showEndScreen: true,
  };
}
