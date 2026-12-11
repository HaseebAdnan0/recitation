import archiveOrg from "@/data/recordings/archive-org.json";
import yasserAlDosari from "@/data/recordings/yasser-al-dosari.json";
import type { Recording } from "@/lib/recordings/types";

export const CATALOG = [yasserAlDosari, archiveOrg].flat() as unknown as Recording[];

const IDS = new Set(CATALOG.map((r) => r.id));

export function isRecordingId(value: unknown): value is string {
  return typeof value === "string" && IDS.has(value);
}
