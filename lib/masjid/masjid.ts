// A masjid's own details, put on its clips only: safe to import from client and server.

import { AYAHTV_BRANDING, END_LINE_MAX, END_SITE_MAX, logoProblem, type Branding } from "@/lib/branding/branding";

export const MASJID_NAME_MAX = END_SITE_MAX;
export const IMAM_NAME_MAX = END_LINE_MAX;

export interface Masjid {
  name: string;
  /** Blank when not given. */
  imam: string;
  /** The logo as a data URL. */
  image: string;
}

/** Read a masjid from JSON, or say what is wrong with it. */
export function readMasjid(value: unknown): { masjid: Masjid } | { problem: string } {
  const { name, imam, image } = (value ?? {}) as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim()) return { problem: "Add the masjid's name." };
  if (typeof imam !== "string") return { problem: "Invalid masjid details." };
  if (name.length > MASJID_NAME_MAX) return { problem: `Keep the name under ${MASJID_NAME_MAX} characters.` };
  if (imam.length > IMAM_NAME_MAX) return { problem: `Keep the imam's name under ${IMAM_NAME_MAX} characters.` };
  const problem = logoProblem(image);
  if (problem) return { problem };
  return { masjid: { name: name.trim(), imam: imam.trim(), image: image as string } };
}

/** The masjid's logo on the video, and its name and imam on the end screen. */
export function masjidBranding({ name, imam, image }: Masjid): Branding {
  return { ...AYAHTV_BRANDING, logo: "own", image, endLine: imam, endSite: name };
}
