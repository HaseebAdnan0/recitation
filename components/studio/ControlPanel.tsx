"use client";

import type { StudioSource } from "@/lib/types";
import { useStudio } from "@/lib/store";
import { ReciterSelect } from "@/components/ui/ReciterSelect";
import { ArchiveYearSelect } from "@/components/ui/ArchiveYearSelect";
import { Eyebrow, Segmented, Slider, Toggle } from "@/components/ui/controls";
import { TranslationPicker } from "@/components/studio/TranslationPicker";
import { BackgroundSection } from "@/components/studio/BackgroundSection";
import { PlatformPresets } from "@/components/studio/PlatformPresets";
import { FadeControls } from "@/components/studio/FadeControls";
import { StudioClipsPanel } from "@/components/studio/StudioClipsPanel";
import { cn, formatEstimate, resolveExportDimensions, RESOLUTION_OPTIONS } from "@/lib/utils";
import type { AspectRatio, ExportResolution, TextSplit, TranslationFont } from "@/lib/types";

export type InspectorTab = "style" | "audio" | "clips";

const FORMAT_OPTIONS: Array<{ value: AspectRatio; label: React.ReactNode; sub?: string }> = [
  { value: "16:9", label: <FormatIcon w={20} h={12} />, sub: "16:9" },
  { value: "9:16", label: <FormatIcon w={11} h={19} />, sub: "9:16" },
  { value: "1:1", label: <FormatIcon w={15} h={15} />, sub: "1:1" },
  { value: "4:5", label: <FormatIcon w={13} h={16} />, sub: "4:5" },
];

function FormatIcon({ w, h }: { w: number; h: number }) {
  return (
    <span
      className="block rounded-[3px] border-2 border-current"
      style={{ width: w, height: h }}
    />
  );
}

export function ControlPanel({
  tab,
  onTabChange,
  eyebrow,
  heading,
  selectedCount,
  estimateMs,
  isCustom,
  sources,
}: {
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  eyebrow: string;
  heading: string;
  selectedCount: number;
  estimateMs: number;
  isCustom: boolean;
  sources: StudioSource[];
}) {
  const config = useStudio((s) => s.config);
  const updateConfig = useStudio((s) => s.updateConfig);
  const setTranslationId = useStudio((s) => s.setTranslationId);
  const setFades = useStudio((s) => s.setFades);

  const exportDims = resolveExportDimensions(config.aspectRatio, config.resolution);
  const primarySource = sources[0] ?? null;

  return (
    <div className="space-y-5">
      {/* Compact project header */}
      <div>
        <Eyebrow>{eyebrow}</Eyebrow>
        <h2 className="mt-1 truncate font-display text-xl text-fg">{heading}</h2>
        <p className="mt-0.5 text-xs text-muted">
          {selectedCount} {selectedCount === 1 ? "ayah" : "ayahs"}
          {estimateMs > 0 && (
            <>
              , <span className="text-emerald tabular-nums">about {formatEstimate(estimateMs)}</span>
            </>
          )}
        </p>
      </div>

      {/* Inspector tabs */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-surface p-1">
        {(
          [
            { id: "style", label: "Look", tour: "studio-tab-look" },
            { id: "audio", label: "Sound", tour: "studio-tab-sound" },
            { id: "clips", label: "Clips", tour: "studio-tab-clips" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            data-tour={item.tour}
            onClick={() => onTabChange(item.id)}
            className={cn(
              "rounded-lg px-2 py-1.5 text-xs font-medium transition-colors",
              tab === item.id ? "bg-white/12 text-fg" : "text-muted hover:text-fg",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "style" && (
        <div className="space-y-5">
          <PlatformPresets config={config} durationMs={estimateMs} onChoose={updateConfig} />

          {/* Format */}
          <div className="space-y-2">
            <Eyebrow>Video format</Eyebrow>
            <Segmented
              options={FORMAT_OPTIONS}
              value={config.aspectRatio}
              onChange={(v) => updateConfig({ aspectRatio: v, platform: undefined })}
            />
          </div>

          {/* Resolution */}
          <div className="space-y-2">
            <Eyebrow>
              Resolution
              <span className="text-muted tabular-nums"> ({exportDims.width} × {exportDims.height})</span>
            </Eyebrow>
            <Segmented<ExportResolution>
              options={RESOLUTION_OPTIONS.map((r) => ({
                value: r,
                label: <span className="text-sm">{r}</span>,
              }))}
              value={config.resolution}
              onChange={(v) => updateConfig({ resolution: v })}
            />
          </div>

          <div data-tour="studio-text" className="space-y-5">
            <div className="space-y-2">
              <Eyebrow>Text on screen</Eyebrow>
              <Segmented<TextSplit>
                options={[
                  { value: "phrase", label: <span className="text-sm">Short phrases</span> },
                  { value: "ayah", label: <span className="text-sm">Whole ayah</span> },
                ]}
                value={config.textSplit}
                onChange={(v) => updateConfig({ textSplit: v })}
              />
              {config.textSplit === "phrase" && (
                <p className="text-xs text-muted">
                  Follows the reciter&apos;s pauses and repeats. Translations are split by estimate, so check them before
                  you post.
                </p>
              )}
            </div>

            <Toggle
              label="Arabic"
              checked={config.showArabic}
              onChange={(v) => updateConfig(v ? { showArabic: true } : { showArabic: false, showTranslation: true })}
            />

            {config.showArabic && (
              <>
                {/* Arabic size */}
                <Slider
                  label="Arabic size"
                  value={config.arabicSize}
                  min={36}
                  max={120}
                  suffix="px"
                  onChange={(v) => updateConfig({ arabicSize: v })}
                />

                {/* Line spacing */}
                <Slider
                  label="Arabic line spacing"
                  value={config.lineSpacing}
                  min={1.4}
                  max={3}
                  step={0.1}
                  suffix="×"
                  onChange={(v) => updateConfig({ lineSpacing: v })}
                />
              </>
            )}
          </div>

          {/* Translation */}
          <div data-tour="studio-translation" className="space-y-3">
            <Toggle
              label="Translation"
              checked={config.showTranslation}
              onChange={(v) => updateConfig(v ? { showTranslation: true } : { showTranslation: false, showArabic: true })}
            />
            {config.showTranslation && (
              <div className="space-y-3 border-l border-border pl-3">
                <TranslationPicker value={config.translationId} onChange={setTranslationId} />
                <Slider
                  label="Translation size"
                  value={config.translationSize}
                  min={18}
                  max={64}
                  suffix="px"
                  onChange={(v) => updateConfig({ translationSize: v })}
                />
                <div className="space-y-2">
                  <Eyebrow>Translation font</Eyebrow>
                  <Segmented<TranslationFont>
                    options={[
                      { value: "sans", label: <span className="text-sm">Default</span> },
                      { value: "cinzel", label: <span className="font-display text-sm">Cinzel</span> },
                    ]}
                    value={config.translationFont}
                    onChange={(v) => updateConfig({ translationFont: v })}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Text colour */}
          <div className="space-y-2">
            <Eyebrow>Text color</Eyebrow>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={config.textColor}
                onChange={(e) => updateConfig({ textColor: e.target.value })}
                className="h-9 w-9 cursor-pointer rounded-lg border border-border bg-transparent"
              />
              <span className="text-xs tabular-nums text-muted">{config.textColor}</span>
            </div>
          </div>

          {/* Overlay */}
          <Slider
            label="Dark overlay"
            value={Math.round(config.overlayOpacity * 100)}
            min={0}
            max={90}
            suffix="%"
            onChange={(v) => updateConfig({ overlayOpacity: v / 100 })}
          />

          {/* Background */}
          <BackgroundSection />
        </div>
      )}

      {tab === "audio" && (
        <div className="space-y-5">
          {/* Audio source(s) */}
          <div className="space-y-2">
            <Eyebrow>{sources.length > 1 ? `Audio sources (${sources.length})` : "Recitation source"}</Eyebrow>
            {!isCustom && sources.length <= 1 && (
              <div className="space-y-2">
                <ReciterSelect />
                <ArchiveYearSelect />
              </div>
            )}
            {(isCustom || sources.length > 1 || primarySource?.archiveCredit) && (
              <ul className="space-y-1.5">
                {sources.map((src) => (
                  <li
                    key={src.id}
                    className="rounded-xl border border-border bg-surface px-3 py-2 text-xs text-muted"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-gold">●</span>
                      <span className="truncate text-fg">{src.name}</span>
                    </div>
                    {src.archiveCredit && (
                      <a
                        href={src.archiveCredit.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-block text-xs text-emerald underline-offset-2 hover:underline"
                      >
                        Streamed from {src.archiveCredit.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Fade In & Fade Out */}
          <div data-tour="studio-fades" className="space-y-2 border-t border-border pt-4">
            <Eyebrow>Soft start and end</Eyebrow>
            <FadeControls value={config.fades} onChange={setFades} />
          </div>
        </div>
      )}

      {tab === "clips" && <StudioClipsPanel primarySource={primarySource} />}
    </div>
  );
}
