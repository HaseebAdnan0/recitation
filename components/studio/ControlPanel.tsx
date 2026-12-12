"use client";

import type { StudioSource } from "@/lib/types";
import { useStudio } from "@/lib/store";
import { ReciterSelect } from "@/components/ui/ReciterSelect";
import { ArchiveYearSelect } from "@/components/ui/ArchiveYearSelect";
import { Eyebrow, Segmented, Slider, Toggle } from "@/components/ui/controls";
import { TranslationPicker } from "@/components/studio/TranslationPicker";
import { SpokenVoicePicker } from "@/components/studio/SpokenVoicePicker";
import { BackgroundSection } from "@/components/studio/BackgroundSection";
import { BrandingControls } from "@/components/studio/BrandingControls";
import { VideoFormat } from "@/components/studio/VideoFormat";
import { FadeControls } from "@/components/studio/FadeControls";
import { StudioClipsPanel } from "@/components/studio/StudioClipsPanel";
import { usePlanConfig } from "@/hooks/usePlanConfig";
import type { SpokenTranslation } from "@/hooks/useSpokenClips";
import { cn, formatEstimate } from "@/lib/utils";
import type { ArabicScript, TextSplit, TranslationFont } from "@/lib/types";

const ARABIC_SCRIPT_OPTIONS: Array<{ value: ArabicScript; label: string }> = [
  { value: "uthmani", label: "Uthmani" },
  { value: "indopak", label: "Indo-Pak" },
  { value: "mushaf", label: "Mushaf" },
];

export type InspectorTab = "style" | "audio" | "clips";

export function ControlPanel({
  tab,
  onTabChange,
  eyebrow,
  heading,
  selectedCount,
  estimateMs,
  isCustom,
  spoken,
  sources,
}: {
  tab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  eyebrow: string;
  heading: string;
  selectedCount: number;
  estimateMs: number;
  isCustom: boolean;
  spoken: SpokenTranslation;
  sources: StudioSource[];
}) {
  const config = usePlanConfig();
  const updateConfig = useStudio((s) => s.updateConfig);
  const setTranslationId = useStudio((s) => s.setTranslationId);
  const setFades = useStudio((s) => s.setFades);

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
          <VideoFormat config={config} durationMs={estimateMs} onChange={updateConfig} />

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
                  Translations are split by estimate, so check them before you post.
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
                <div className="space-y-2">
                  <Eyebrow>Script</Eyebrow>
                  <Segmented<ArabicScript>
                    options={ARABIC_SCRIPT_OPTIONS}
                    value={config.arabicScript}
                    onChange={(v) => updateConfig({ arabicScript: v })}
                  />
                </div>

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

          <div className="flex items-center gap-3">
            <Eyebrow className="flex-1">Highlight each word</Eyebrow>
            {config.highlightWords && (
              <input
                type="color"
                aria-label="Highlight color"
                value={config.highlightColor}
                onChange={(e) => updateConfig({ highlightColor: e.target.value })}
                className="h-7 w-9 cursor-pointer rounded-lg border border-border bg-transparent"
              />
            )}
            <Toggle checked={config.highlightWords} onChange={(v) => updateConfig({ highlightWords: v })} />
          </div>
          <Toggle
            label="Surah and ayah number"
            checked={config.showReference}
            onChange={(v) => updateConfig({ showReference: v })}
          />
          <BrandingControls />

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

          <SpokenVoicePicker config={config} spoken={spoken} onChange={updateConfig} />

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

          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between [&::-webkit-details-marker]:hidden">
              <Eyebrow>Text shadow</Eyebrow>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted transition-transform group-open:rotate-180" aria-hidden>
                <path d="M6 9l6 6 6-6" />
              </svg>
            </summary>
            <div className="mt-3 space-y-3 border-l border-border pl-3">
              <Slider
                label="Strength"
                value={Math.round(config.shadowOpacity * 100)}
                min={0}
                max={100}
                suffix="%"
                onChange={(v) => updateConfig({ shadowOpacity: v / 100 })}
              />
              <Slider label="Blur" value={config.shadowBlur} min={0} max={40} suffix="px" onChange={(v) => updateConfig({ shadowBlur: v })} />
              <Slider label="Spread" value={config.shadowSpread} min={0} max={20} suffix="px" onChange={(v) => updateConfig({ shadowSpread: v })} />
            </div>
          </details>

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
