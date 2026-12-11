import { Eyebrow } from "@/components/ui/controls";
import { PLATFORMS, platformNote, type Platform } from "@/lib/platforms";
import type { StudioConfig } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS: Record<Platform["icon"], React.ReactNode> = {
  instagram: (
    <g fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" />
    </g>
  ),
  youtube: (
    <path
      fill="currentColor"
      fillRule="evenodd"
      d="M5 5h14a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4Zm5 3.8v6.4l5.5-3.2Z"
    />
  ),
  tiktok: (
    <path
      fill="currentColor"
      d="M13 2h3.2c.2 2.5 1.8 4.2 4.3 4.5v3.3c-1.6 0-3-.5-4.2-1.3v6.8A6.3 6.3 0 1 1 10 9v3.4a3 3 0 1 0 3 2.9Z"
    />
  ),
};

/** One-click sizes for the places people post. */
export function PlatformPresets({
  config,
  durationMs,
  onChoose,
}: {
  config: StudioConfig;
  durationMs: number;
  onChoose: (patch: Partial<StudioConfig>) => void;
}) {
  const note = platformNote(config.platform, durationMs);
  return (
    <div className="space-y-2">
      <Eyebrow>Post to</Eyebrow>
      <div className="grid grid-cols-2 gap-2">
        {PLATFORMS.map(({ id, label, icon, aspectRatio }) => (
          <button
            key={id}
            type="button"
            aria-pressed={config.platform === id}
            onClick={() => onChoose({ platform: id, aspectRatio, resolution: "1080p" })}
            className={cn(
              "flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-sm transition-colors",
              config.platform === id
                ? "border-emerald/60 bg-emerald/10 text-emerald"
                : "border-border bg-surface text-muted hover:border-border-strong hover:text-fg",
            )}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden className="shrink-0">
              {ICONS[icon]}
            </svg>
            <span className="min-w-0 flex-1 truncate">{label}</span>
          </button>
        ))}
      </div>
      {note && <p className="text-xs text-gold">{note}</p>}
    </div>
  );
}
