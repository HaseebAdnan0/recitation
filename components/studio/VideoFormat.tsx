import { Dropdown } from "@/components/ui/Dropdown";
import { PLATFORMS, platformNote, type Platform } from "@/lib/platforms";
import type { AspectRatio, StudioConfig } from "@/lib/types";
import { resolveExportDimensions, RESOLUTION_OPTIONS } from "@/lib/utils";

const FORMATS: Array<{ value: AspectRatio; label: string; detail: string }> = [
  { value: "16:9", label: "16:9", detail: "Wide" },
  { value: "9:16", label: "9:16", detail: "Tall" },
  { value: "1:1", label: "1:1", detail: "Square" },
  { value: "4:5", label: "4:5", detail: "Portrait" },
];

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

/** Where the video will be posted, and its shape and resolution. */
export function VideoFormat({
  config,
  durationMs,
  onChange,
}: {
  config: StudioConfig;
  durationMs: number;
  onChange: (patch: Partial<StudioConfig>) => void;
}) {
  const note = platformNote(config.platform, durationMs);
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_5rem] gap-2">
        <Dropdown
          label="Post to"
          placeholder="Post to"
          options={PLATFORMS.map(({ id, label, icon, aspectRatio }) => ({
            value: id,
            label,
            detail: aspectRatio,
            icon: (
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden className="shrink-0">
                {ICONS[icon]}
              </svg>
            ),
          }))}
          value={config.platform}
          onChange={(id) => {
            const platform = PLATFORMS.find((option) => option.id === id);
            if (platform) onChange({ platform: id, aspectRatio: platform.aspectRatio, resolution: "1080p" });
          }}
        />
        <Dropdown
          label="Video format"
          align="right"
          options={FORMATS}
          value={config.aspectRatio}
          onChange={(aspectRatio) => onChange({ aspectRatio, platform: undefined })}
        />
        <Dropdown
          label="Resolution"
          align="right"
          options={RESOLUTION_OPTIONS.map((value) => {
            const { width, height } = resolveExportDimensions(config.aspectRatio, value);
            return { value, label: value, detail: `${width} × ${height}` };
          })}
          value={config.resolution}
          onChange={(resolution) => onChange({ resolution })}
        />
      </div>
      {note && <p className="text-xs text-gold">{note}</p>}
    </div>
  );
}
