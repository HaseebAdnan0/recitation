"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useStudio } from "@/lib/store";
import {
  getChapterAudio,
  getChapterTranslation,
  getChapterVerses,
  getSurah,
} from "@/lib/quran/api";
import { buildTimeline } from "@/lib/render/timing";
import { proxied } from "@/lib/proxy-hosts";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Modal";
import { StudioPreview, type DisplayVerse } from "@/components/studio/StudioPreview";
import { ControlPanel } from "@/components/studio/ControlPanel";
import { ExportModal } from "@/components/studio/ExportModal";
import type { ExportInput } from "@/lib/render/exporter";
import type { VerseTiming } from "@/lib/types";

export function StudioView() {
  const router = useRouter();
  const surahNumber = useStudio((s) => s.surahNumber);
  const selectedAyahs = useStudio((s) => s.selectedAyahs);
  const config = useStudio((s) => s.config);
  const customAudio = useStudio((s) => s.customAudio);
  const customTimings = useStudio((s) => s.customTimings);
  const title = useStudio((s) => s.title);

  const isCustom = !!customAudio;
  const surah = surahNumber ? getSurah(surahNumber) : undefined;

  const [arabicMap, setArabicMap] = useState<Map<number, string> | null>(null);
  const [translationMap, setTranslationMap] = useState<Map<number, string> | null>(null);
  const [audio, setAudio] = useState<{ audioUrl: string; timings: VerseTiming[] } | null>(null);
  const [audioErr, setAudioErr] = useState<string | null>(null);

  const [exportOpen, setExportOpen] = useState(false);
  const [exportInput, setExportInput] = useState<ExportInput | null>(null);

  // Redirect if nothing staged.
  useEffect(() => {
    if (!surahNumber) router.replace("/");
  }, [surahNumber, router]);

  // Arabic text (once per surah).
  useEffect(() => {
    if (!surahNumber) return;
    let alive = true;
    setArabicMap(null);
    getChapterVerses(surahNumber, { translationId: 0 })
      .then((verses) => {
        if (!alive) return;
        setArabicMap(new Map(verses.map((v) => [v.number, v.arabic])));
      })
      .catch(() => alive && setArabicMap(new Map()));
    return () => {
      alive = false;
    };
  }, [surahNumber]);

  // Translation (per surah + translation id).
  useEffect(() => {
    if (!surahNumber) return;
    let alive = true;
    getChapterTranslation(surahNumber, config.translationId)
      .then((m) => alive && setTranslationMap(m))
      .catch(() => alive && setTranslationMap(new Map()));
    return () => {
      alive = false;
    };
  }, [surahNumber, config.translationId]);

  // Audio + timings.
  useEffect(() => {
    if (!surahNumber) return;
    let alive = true;
    setAudioErr(null);
    if (isCustom && customAudio) {
      // Local uploads are same-origin blob/data URLs (no CORS needed). Community
      // recitations are remote R2 URLs, so route them through the media proxy
      // for a CORS-clean fetch — same as reciter audio.
      const isLocal =
        customAudio.url.startsWith("blob:") || customAudio.url.startsWith("data:");
      setAudio({
        audioUrl: isLocal ? customAudio.url : proxied(customAudio.url),
        timings: customTimings ?? [],
      });
      return;
    }
    setAudio(null);
    getChapterAudio(config.reciterId, surahNumber)
      .then((d) => alive && setAudio({ audioUrl: proxied(d.audioUrl), timings: d.timings }))
      .catch(() => alive && setAudioErr("Could not load reciter audio. Try another reciter."));
    return () => {
      alive = false;
    };
  }, [surahNumber, config.reciterId, isCustom, customAudio, customTimings]);

  const selectedSet = useMemo(() => new Set(selectedAyahs), [selectedAyahs]);

  const timeline = useMemo(() => {
    const timings = (audio?.timings ?? []).filter((t) => selectedSet.has(t.number));
    return buildTimeline(timings);
  }, [audio, selectedSet]);

  const displayVerses = useMemo<DisplayVerse[]>(() => {
    return timeline.entries.map((e) => ({
      number: e.number,
      arabic: arabicMap?.get(e.number) ?? "",
      translation: translationMap?.get(e.number),
    }));
  }, [timeline, arabicMap, translationMap]);

  if (!surah) {
    return (
      <div className="grid flex-1 place-items-center text-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  const loading = !arabicMap || !audio;
  const ready = displayVerses.length > 0 && timeline.durationMs > 0;

  function handleGenerate() {
    if (!audio || !ready) return;
    setExportInput({
      config,
      audioUrl: audio.audioUrl,
      background: config.background,
      verses: displayVerses.map((v) => ({ arabic: v.arabic, translation: v.translation })),
      timeline,
      fileName: `${surah!.nameSimple.replace(/[^\w]+/g, "")}_${selectedAyahs[0]}-${selectedAyahs[selectedAyahs.length - 1]}.mp4`,
    });
    setExportOpen(true);
  }

  return (
    <div className="flex flex-col lg:h-[100dvh] lg:overflow-hidden">
      {/* Top bar */}
      <header className="flex shrink-0 items-center justify-between border-b border-border px-5 py-3">
        <Link href={`/surah/${surah.number}`} className="flex items-center gap-2 text-sm text-muted transition-colors hover:text-fg">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>
          Back
        </Link>
        <div className="text-sm text-muted">
          {title || `${surah.nameSimple} · Studio`}
        </div>
        <div className="w-12" />
      </header>

      <div className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">
        {/* Preview */}
        <main className="flex flex-1 items-center justify-center p-6 lg:min-h-0">
          {loading ? (
            <div className="flex flex-col items-center gap-3 text-muted">
              <Spinner className="h-6 w-6" />
              <span className="text-sm">{audioErr ?? "Loading recitation…"}</span>
            </div>
          ) : ready ? (
            <StudioPreview verses={displayVerses} timeline={timeline} audioUrl={audio!.audioUrl} />
          ) : (
            <div className="max-w-sm text-center text-muted">
              <p className="text-sm">
                {audioErr ??
                  "No timing data for this selection. Pick another reciter or verses."}
              </p>
            </div>
          )}
        </main>

        {/* Controls */}
        <aside className="flex w-full flex-col border-t border-border lg:min-h-0 lg:w-[380px] lg:border-l lg:border-t-0">
          <div className="flex-1 overflow-y-auto p-5 lg:min-h-0">
            <ControlPanel
              surah={surah}
              selectedCount={selectedAyahs.length}
              estimateMs={timeline.durationMs}
              isCustom={isCustom}
            />
          </div>
          <div className="shrink-0 border-t border-border p-4">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              disabled={!ready}
              onClick={handleGenerate}
            >
              Generate video
            </Button>
          </div>
        </aside>
      </div>

      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} input={exportInput} />
    </div>
  );
}
