"use client";

import { useStudio } from "@/lib/store";
import { getReciters } from "@/lib/quran/api";
import { Eyebrow, Segmented, Slider, Toggle } from "@/components/ui/controls";
import { TranslationPicker } from "@/components/studio/TranslationPicker";
import { BackgroundPanel } from "@/components/studio/BackgroundPanel";
import { formatEstimate, resolveExportDimensions, RESOLUTION_OPTIONS } from "@/lib/utils";
import type {
  AspectRatio,
  ExportResolution,
  SurahMeta,
  TranslationFont,
} from "@/lib/types";

const RECITERS = getReciters();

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
  surah,
  selectedCount,
  estimateMs,
  isCustom,
}: {
  surah: SurahMeta;
  selectedCount: number;
  estimateMs: number;
  isCustom: boolean;
}) {
  const config = useStudio((s) => s.config);
  const updateConfig = useStudio((s) => s.updateConfig);
  const setTranslationId = useStudio((s) => s.setTranslationId);
  const setBackground = useStudio((s) => s.setBackground);

  const exportDims = resolveExportDimensions(config.aspectRatio, config.resolution);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <Eyebrow>Surah {surah.number}</Eyebrow>
        <h2 className="mt-1 font-display text-2xl">{surah.nameSimple}</h2>
        <p className="mt-1 text-xs text-muted">
          {selectedCount} {selectedCount === 1 ? "ayah" : "ayahs"} selected
          {estimateMs > 0 && (
            <>
              , <span className="text-emerald tabular-nums">about {formatEstimate(estimateMs)}</span>
            </>
          )}
        </p>
      </div>

      {/* Reciter */}
      <div className="space-y-2">
        <Eyebrow>Reciter</Eyebrow>
        {isCustom ? (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-muted">
            <span className="text-gold">●</span> Your imported recitation
          </div>
        ) : (
          <select
            value={config.reciterId}
            onChange={(e) => updateConfig({ reciterId: Number(e.target.value) })}
            className="w-full appearance-none rounded-xl border border-border bg-surface px-3 py-2.5 text-sm outline-none transition-colors hover:border-border-strong focus-visible:border-border-strong focus-visible:ring-2 focus-visible:ring-emerald/40"
          >
            {RECITERS.map((r) => (
              <option key={r.id} value={r.id} className="bg-bg-soft">
                {r.name}
                {r.style ? ` (${r.style})` : ""}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Format */}
      <div className="space-y-2">
        <Eyebrow>Video format</Eyebrow>
        <Segmented
          options={FORMAT_OPTIONS}
          value={config.aspectRatio}
          onChange={(v) => updateConfig({ aspectRatio: v })}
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

      {/* Arabic size */}
      <Slider
        label="Arabic size"
        value={config.arabicSize}
        min={36}
        max={120}
        suffix="px"
        onChange={(v) => updateConfig({ arabicSize: v })}
      />

      {/* Translation */}
      <div className="space-y-3">
        <Toggle
          label="Translation"
          checked={config.showTranslation}
          onChange={(v) => updateConfig({ showTranslation: v })}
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
      <div className="space-y-2">
        <Eyebrow>Background</Eyebrow>
        <BackgroundPanel
          aspectRatio={config.aspectRatio}
          value={config.background}
          onChange={setBackground}
        />
      </div>
    </div>
  );
}
