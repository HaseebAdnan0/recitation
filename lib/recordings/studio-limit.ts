import { isAllowedProxyHost } from "@/lib/proxy-hosts";
import type { Recording, RecordingKind } from "@/lib/recordings/types";

/** The server holds the whole file while it finds the ayahs. */
export const MAX_STUDIO_BYTES = 100_000_000;
const NOT_RECITATION: RecordingKind[] = ["dua", "sermon", "talk"];

/** Why a recording can't be opened in the Studio, or null if it can. */
export function studioLimit({ kind, bytes, audioUrl, timingsId }: Recording): string | null {
  if (NOT_RECITATION.includes(kind)) return "Listen only";
  if (!timingsId && (bytes ?? 0) > MAX_STUDIO_BYTES) return "Too long for Studio";
  return isAllowedProxyHost(audioUrl) ? null : "Listen only";
}
