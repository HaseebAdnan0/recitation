import type { CutSeverity } from "@/lib/quran/waqf";

/** Text + border colours for a stop-point verdict. */
export const SEVERITY_TONE: Record<CutSeverity, string> = {
  ok: "border-emerald/30 bg-emerald/5 text-emerald",
  soft: "border-gold/30 bg-gold/5 text-gold",
  high: "border-red-400/40 bg-red-500/10 text-red-300",
};

/** Small dot colour for a stop-point verdict. */
export const SEVERITY_DOT: Record<CutSeverity, string> = {
  ok: "bg-emerald",
  soft: "bg-gold",
  high: "bg-red-400",
};
