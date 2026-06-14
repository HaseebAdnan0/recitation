import type { AspectRatio, BackgroundSearchResponse } from "@/lib/types";

export type BackgroundProvider = "pexels" | "pixabay";
export type BackgroundType = "video" | "photo";
export type BackgroundOrientation = "landscape" | "portrait" | "square";

export interface SearchBackgroundsOptions {
  q: string;
  page: number;
  orientation: BackgroundOrientation;
}

/** Map a Studio aspect ratio to the orientation our stock providers understand. */
export function orientationForAspect(aspect: AspectRatio): BackgroundOrientation {
  switch (aspect) {
    case "16:9":
      return "landscape";
    case "9:16":
      return "portrait";
    case "1:1":
      return "square";
    case "4:5":
      // Tall-ish; closest stock orientation is portrait.
      return "portrait";
    default:
      return "landscape";
  }
}

/**
 * Search stock backgrounds via our own proxy routes (which hold the API keys).
 * Returns an empty/disabled response on network errors so the UI can degrade
 * gracefully.
 */
export async function searchBackgrounds(
  provider: BackgroundProvider,
  type: BackgroundType,
  opts: SearchBackgroundsOptions,
): Promise<BackgroundSearchResponse> {
  const params = new URLSearchParams({
    q: opts.q || "nature",
    page: String(opts.page),
    orientation: opts.orientation,
  });
  const path = `/api/${provider}/${type === "video" ? "videos" : "photos"}?${params.toString()}`;

  try {
    const res = await fetch(path);
    if (!res.ok) {
      return { results: [], page: opts.page, hasMore: false };
    }
    return (await res.json()) as BackgroundSearchResponse;
  } catch {
    return { results: [], page: opts.page, hasMore: false };
  }
}
