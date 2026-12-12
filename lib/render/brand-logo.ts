// The user's own logo, loaded before drawing, as drawing a frame can't wait for it.

import type { Branding } from "@/lib/branding/branding";

/** Logos kept loaded, so undo and switching projects show theirs at once. */
const MAX_KEPT = 4;
const loaded = new Map<string, HTMLImageElement>();

/** Load the logo that this branding shows, if it has one. */
export async function loadLogo(branding: Branding | null | undefined): Promise<void> {
  if (branding?.logo !== "own" || !branding.image || loaded.has(branding.image)) return;
  const image = new Image();
  image.src = branding.image;
  try {
    await image.decode();
  } catch {
    throw new Error("Your logo failed to load. Upload it again under Branding.");
  }
  loaded.set(branding.image, image);
  const [oldest] = loaded.keys();
  if (loaded.size > MAX_KEPT) loaded.delete(oldest);
}

/** A logo `loadLogo` has loaded, or null. */
export function readyLogo(url: string | null): HTMLImageElement | null {
  return (url && loaded.get(url)) || null;
}
