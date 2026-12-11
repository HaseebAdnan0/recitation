import type { AspectRatio, BackgroundAsset } from "@/lib/types";

// Every background offered was looked at before it was added to
// data/backgrounds.json. There is no search, so nothing else can turn up.

export const BACKGROUND_CATEGORIES = {
  sky: "Sky",
  night: "Night",
  sea: "Sea",
  water: "Rivers and lakes",
  rain: "Rain",
  mountains: "Mountains",
  forest: "Forest",
  plants: "Plants",
  desert: "Desert",
  mosque: "Mosques",
  dark: "Dark",
} as const;

export type BackgroundCategory = keyof typeof BACKGROUND_CATEGORIES;

export interface LibraryBackground extends BackgroundAsset {
  category: BackgroundCategory;
}

/** The whole library, loaded the first time it is asked for. */
export async function loadBackgroundLibrary(): Promise<LibraryBackground[]> {
  const { default: entries } = await import("@/data/backgrounds.json");
  return (entries as Array<Omit<LibraryBackground, "source">>).map((entry) => ({ ...entry, source: "pexels" }));
}

const isTall = ({ width, height }: BackgroundAsset) => height > width;

/** Backgrounds of one type, those that fill the video's shape best first. */
export function chooseBackgrounds(
  library: LibraryBackground[],
  { type, category, aspectRatio }: { type: BackgroundAsset["type"]; category: BackgroundCategory | null; aspectRatio: AspectRatio },
): LibraryBackground[] {
  const wantsTall = aspectRatio === "9:16" || aspectRatio === "4:5";
  const matches = library.filter((entry) => entry.type === type && (!category || entry.category === category));
  return [...matches.filter((entry) => isTall(entry) === wantsTall), ...matches.filter((entry) => isTall(entry) !== wantsTall)];
}

/** One from each category in turn, so browsing everything shows some of each. */
export function mixCategories(backgrounds: LibraryBackground[]): LibraryBackground[] {
  const groups = Object.values(Object.groupBy(backgrounds, ({ category }) => category));
  const longest = Math.max(0, ...groups.map((group) => group.length));
  return Array.from({ length: longest }, (_, i) => groups.flatMap((group) => group[i] ?? [])).flat();
}
