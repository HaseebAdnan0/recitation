"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useStudio } from "@/lib/store";
import {
  getChapterAudio,
  getChapterTranslation,
  getSurah,
} from "@/lib/quran/api";
import { buildTimeline, canTrim, trimTimings } from "@/lib/render/timing";
import { buildScreens } from "@/lib/render/screens";
import { passageOf, reviewPassage } from "@/lib/quran/waqf";
import { segmentsLabel, segmentsOfTimings } from "@/lib/quran/segments";
import { useManySurahWords } from "@/hooks/useSurahWords";
import { PassageWarnings } from "@/components/passage/PassageWarnings";
import { proxied } from "@/lib/proxy-hosts";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Modal";
import { StudioPreview, type DisplayVerse } from "@/components/studio/StudioPreview";
import { ControlPanel } from "@/components/studio/ControlPanel";
import { ExportModal } from "@/components/studio/ExportModal";
import type { ExportInput } from "@/lib/render/exporter";
import type { Ayah, PassageRange, VerseTiming } from "@/lib/types";

/** The ayah's text, cut to words `from..to` when the passage is trimmed there. */
function ayahText(ayah: Ayah | undefined, from: number | null, to: number | null): string {
  if (!ayah) return "";
  if ((from === null && to === null) || !ayah.words?.length) return ayah.arabic;
  return ayah.words
    .filter((w) => w.position >= (from ?? 1) && w.position <= (to ?? Infinity))
    .map((w) => w.textUthmani)
    .join(" ");
}

export function StudioView() {
  const router = useRouter();
  const surahNumber = useStudio((s) => s.surahNumber);
  const selectedAyahs = useStudio((s) => s.selectedAyahs);
  const config = useStudio((s) => s.config);
  const customAudio = useStudio((s) => s.customAudio);
  const customTimings = useStudio((s) => s.customTimings);
  const title = useStudio((s) => s.title);
  const startWord = useStudio((s) => s.startWord);
  const endWord = useStudio((s) => s.endWord);
  const setPassage = useStudio((s) => s.setPassage);

  const isCustom = !!customAudio;
  const surah = surahNumber ? getSurah(surahNumber) : undefined;

  const segments = useMemo(
    () => (isCustom ? segmentsOfTimings(customTimings ?? []) : []),
    [isCustom, customTimings],
  );
  // Ayah numbers alone are ambiguous here, so the whole recording plays.
  const severalPassages = segments.length > 1;
  const surahsKey = [...new Set(severalPassages ? segments.map((s) => s.surah) : [surahNumber ?? 0])]
    .filter(Boolean)
    .join(",");
  const wordsBySurah = useManySurahWords(surahsKey ? surahsKey.split(",").map(Number) : []);
  const surahWords = severalPassages ? null : (wordsBySurah?.get(surahNumber ?? 0) ?? null);
  /** Translations by verse key. */
  const [translationMap, setTranslationMap] = useState<Map<string, string> | null>(null);
  const [audio, setAudio] = useState<{ audioUrl: string; timings: VerseTiming[] } | null>(null);
  const [audioErr, setAudioErr] = useState<string | null>(null);

  const [exportOpen, setExportOpen] = useState(false);
  const [exportInput, setExportInput] = useState<ExportInput | null>(null);

  // Redirect if nothing staged.
  useEffect(() => {
    if (!surahNumber) router.replace("/");
  }, [surahNumber, router]);

  // Translations of every surah recited.
  useEffect(() => {
    if (!surahsKey) return;
    let alive = true;
    const byVerseKey = async (surah: number) => {
      const byAyah = await getChapterTranslation(surah, config.translationId);
      return [...byAyah].map(([ayah, text]): [string, string] => [`${surah}:${ayah}`, text]);
    };
    Promise.all(surahsKey.split(",").map((n) => byVerseKey(Number(n)).catch(() => []))).then(
      (entries) => alive && setTranslationMap(new Map(entries.flat())),
    );
    return () => {
      alive = false;
    };
  }, [surahsKey, config.translationId]);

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
      .catch(() => alive && setAudioErr("Reciter audio failed to load. Pick another reciter."));
    return () => {
      alive = false;
    };
  }, [surahNumber, config.reciterId, isCustom, customAudio, customTimings]);

  const selectedSet = useMemo(() => new Set(selectedAyahs), [selectedAyahs]);

  const trim = useMemo(() => ({ startWord, endWord }), [startWord, endWord]);
  const selectedTimings = useMemo(
    () => (audio?.timings ?? []).filter((t) => severalPassages || selectedSet.has(t.number)),
    [audio, severalPassages, selectedSet],
  );
  const trimmable = !severalPassages && canTrim(selectedTimings, trim);

  const ayahByKey = useMemo(
    () => new Map([...(wordsBySurah?.values() ?? [])].flat().map((a) => [a.verseKey, a])),
    [wordsBySurah],
  );

  // One screen per ayah, except long ayahs, which are split across several.
  const screens = useMemo(() => {
    const timings = [...(trimmable ? trimTimings(selectedTimings, trim) : selectedTimings)].sort(
      (a, b) => a.startMs - b.startMs,
    );
    const lastIndex = timings.length - 1;
    return buildScreens(
      timings.map((timing, index) => {
        const fromWord = trimmable && index === 0 ? startWord : null;
        const toWord = trimmable && index === lastIndex ? endWord : null;
        const ayah = ayahByKey.get(timing.verseKey);
        return {
          timing,
          words: ayah?.words,
          arabic: ayahText(ayah, fromWord, toWord),
          translation: translationMap?.get(timing.verseKey),
          fromWord,
          toWord,
        };
      }),
    );
  }, [selectedTimings, trim, trimmable, startWord, endWord, ayahByKey, translationMap]);

  const timeline = useMemo(() => buildTimeline(screens), [screens]);
  const displayVerses = useMemo<DisplayVerse[]>(
    () => screens.map(({ number, arabic, translation }) => ({ number, arabic, translation })),
    [screens],
  );

  const passage = useMemo(
    () => (severalPassages ? null : passageOf(selectedAyahs, trim)),
    [severalPassages, selectedAyahs, trim],
  );
  const review = useMemo(
    () => (passage && surahWords?.length ? reviewPassage(surahWords, passage) : null),
    [passage, surahWords],
  );
  const timedAyahs = useMemo(
    () => new Set((audio?.timings ?? []).map((t) => t.number)),
    [audio],
  );
  const hasTimingsFor = (range: PassageRange) =>
    timedAyahs.has(range.fromAyah) && timedAyahs.has(range.toAyah);

  if (!surah) {
    return (
      <div className="grid flex-1 place-items-center text-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  const loading = !wordsBySurah || !audio;
  const ayahTotal = severalPassages ? selectedTimings.length : selectedAyahs.length;
  const trimmed = startWord !== null || endWord !== null;
  const ready = displayVerses.length > 0 && timeline.durationMs > 0;

  function handleGenerate() {
    if (!audio || !ready) return;
    setExportInput({
      config,
      audioUrl: audio.audioUrl,
      background: config.background,
      verses: displayVerses.map((v) => ({ arabic: v.arabic, translation: v.translation })),
      timeline,
      fileName: `${(severalPassages ? segmentsLabel(segments) : `${surah!.nameSimple}_${selectedAyahs[0]}-${selectedAyahs[selectedAyahs.length - 1]}`).replace(/[^\w-]+/g, "")}.mp4`,
    });
    setExportOpen(true);
  }

  return (
    <div className="flex flex-col lg:h-[100dvh] lg:overflow-hidden">
      {/* Top bar */}
      <header className="flex shrink-0 items-center justify-between border-b border-border px-5 py-3">
        <Link href={severalPassages ? "/" : `/surah/${surah.number}`} className="flex items-center gap-2 text-sm text-muted transition-colors hover:text-fg">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>
          Back
        </Link>
        <div className="text-sm text-muted">
          {title || `Studio: ${severalPassages ? segmentsLabel(segments) : surah.nameSimple}`}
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
                  "No timing data for this selection. Pick another reciter or other ayahs."}
              </p>
            </div>
          )}
        </main>

        {/* Controls */}
        <aside className="flex w-full flex-col border-t border-border lg:min-h-0 lg:w-[380px] lg:border-l lg:border-t-0">
          <div className="flex-1 overflow-y-auto p-5 lg:min-h-0">
            <ControlPanel
              eyebrow={severalPassages ? `${segments.length} passages` : `Surah ${surah.number}`}
              heading={severalPassages ? segmentsLabel(segments) : surah.nameSimple}
              selectedCount={ayahTotal}
              estimateMs={timeline.durationMs}
              isCustom={isCustom}
            />
          </div>
          <div className="shrink-0 space-y-3 border-t border-border p-4">
            <PassageWarnings
              review={review}
              passage={passage}
              onApply={setPassage}
              canApply={hasTimingsFor}
            />
            {trimmed && !trimmable && (
              <p className="text-xs text-faint">
                This audio has no word timings. The whole first and last ayahs play.
              </p>
            )}
            {trimmed && trimmable && config.showTranslation && (
              <p className="text-xs text-faint">
                Partial ayahs show the translation of the whole ayah.
              </p>
            )}
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              disabled={!ready}
              onClick={handleGenerate}
            >
              Export video
            </Button>
          </div>
        </aside>
      </div>

      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} input={exportInput} />
    </div>
  );
}
