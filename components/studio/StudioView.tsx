"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useStudio } from "@/lib/store";
import {
  getChapterAudio,
  getChapterTranslation,
  getReciter,
  getSurah,
  reciterLabel,
} from "@/lib/quran/api";
import { canTrim, END_SCREEN_MS, trimTimings } from "@/lib/render/timing";
import { buildPhraseScreens, heardWords } from "@/lib/render/phrases";
import { buildScreens } from "@/lib/render/screens";
import { scriptArabic } from "@/lib/render/arabic-fonts";
import { compileTimeline, type TimelineScreenInput } from "@/lib/render/audio-fades";
import { placeBackgrounds } from "@/lib/render/backgrounds";
import { passageOf, reviewPassage } from "@/lib/quran/waqf";
import { segmentReference, segmentsLabel, segmentsOfTimings } from "@/lib/quran/segments";
import { nextSegmentId, timingsToSegments } from "@/lib/clips/to-segments";
import { useBrandKit } from "@/hooks/useBrandKit";
import { usePlanConfig } from "@/hooks/usePlanConfig";
import { useStudioShortcuts } from "@/hooks/useStudioShortcuts";
import { useManySurahWords } from "@/hooks/useSurahWords";
import { PassageWarnings } from "@/components/passage/PassageWarnings";
import type { PostSubject } from "@/lib/publish/post-text";
import { proxied } from "@/lib/proxy-hosts";
import { Button } from "@/components/ui/Button";
import { Modal, Spinner } from "@/components/ui/Modal";
import { StudioPreview, type DisplayVerse } from "@/components/studio/StudioPreview";
import { BACKGROUND_SECTION_ID } from "@/components/studio/BackgroundSection";
import { ControlPanel, type InspectorTab } from "@/components/studio/ControlPanel";
import { SaveControl } from "@/components/studio/SaveControl";
import { EXPORT_HASH, ExportPage } from "@/components/studio/ExportPage";
import { STUDIO_GUIDES, STUDIO_TOUR } from "@/components/studio/guides";
import { TimelineDock } from "@/components/studio/TimelineDock";
import { StudioEmptyState } from "@/components/studio/StudioEmptyState";
import { GuidedTour, HelpTourButton, tourSeen } from "@/components/tour/GuidedTour";
import type { ExportInput } from "@/lib/render/exporter";
import { captionTracks } from "@/lib/publish/captions";
import type { Ayah, PassageRange, StudioSource, VerseTiming } from "@/lib/types";

const STUDIO_TOUR_KEY = "ayahtv-studio-tour-v1";

/** The ayah's text, cut to words `from..to` when the segment is trimmed there. */
function ayahText(ayah: Ayah | undefined, from: number | null | undefined, to: number | null | undefined): string {
  if (!ayah) return "";
  if ((from == null && to == null) || !ayah.words?.length) return ayah.arabic;
  return ayah.words
    .filter((w) => w.position >= (from ?? 1) && w.position <= (to ?? Infinity))
    .map((w) => w.textUthmani)
    .join(" ");
}

function playableUrl(url: string): string {
  if (url.startsWith("blob:") || url.startsWith("data:") || url.startsWith("/api/")) return url;
  return proxied(url);
}

export function StudioView() {
  const surahNumber = useStudio((s) => s.surahNumber);
  const selectedAyahs = useStudio((s) => s.selectedAyahs);
  const config = usePlanConfig();
  const customAudio = useStudio((s) => s.customAudio);
  const title = useStudio((s) => s.title);
  const startWord = useStudio((s) => s.startWord);
  const endWord = useStudio((s) => s.endWord);
  const sources = useStudio((s) => s.sources);
  const segments = useStudio((s) => s.segments);
  const setPassage = useStudio((s) => s.setPassage);
  const setTimelineProject = useStudio((s) => s.setTimelineProject);
  const setSourceDuration = useStudio((s) => s.setSourceDuration);

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("style");
  const [sceneMs, setSceneMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [seekRequest, setSeekRequest] = useState<{ ms: number; nonce: number } | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<string | null>(null);
  const [audioErr, setAudioErr] = useState<string | null>(null);
  const [translationMap, setTranslationMap] = useState<Map<string, string> | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const closeExport = useCallback(() => setExportOpen(false), []);
  const [exportInput, setExportInput] = useState<ExportInput | null>(null);
  const [tourOpen, setTourOpen] = useState(false);
  const [guide, setGuide] = useState(STUDIO_TOUR);
  const [guidesOpen, setGuidesOpen] = useState(false);

  const hasProject = segments.length > 0 || surahNumber !== null;
  const isCustom = Object.values(sources).some((s) => s.kind === "custom");

  // Auto-open the Studio walkthrough once on a user's first visit to an active project.
  useEffect(() => {
    if (segments.length === 0 || tourSeen(STUDIO_TOUR_KEY)) return;
    const timer = window.setTimeout(() => setTourOpen(true), 450);
    return () => window.clearTimeout(timer);
  }, [segments.length]);

  const handleTourStep = useCallback((target: string) => {
    if (["studio-tab-look", "studio-text", "studio-translation"].includes(target)) setInspectorTab("style");
    else if (target === "studio-tab-sound" || target === "studio-fades") setInspectorTab("audio");
    else if (target === "studio-tab-clips") setInspectorTab("clips");
  }, []);

  // Hydrate segments from Quran.com reciter (or Haramain archive-by-year) whenever
  // a surah is staged without hydrated segments yet.
  useEffect(() => {
    if (!surahNumber || segments.length > 0 || customAudio) return;
    let alive = true;

    const archiveRef = config.archiveRecitation;
    if (archiveRef) {
      (async () => {
        setAudioErr(null);
        setLoadingStatus("Loading archive recitation…");
        try {
          const { loadArchiveSurah } = await import("@/lib/quran/archive-client");
          const loaded = await loadArchiveSurah(archiveRef, surahNumber, (msg) => {
            if (alive) setLoadingStatus(msg);
          });
          if (!alive) return;
          const chosenSet = new Set(selectedAyahs);
          const wanted =
            chosenSet.size > 0
              ? loaded.timings.filter((t) => chosenSet.has(t.number))
              : loaded.timings;
          const sourceId = nextSegmentId("src");
          const source: StudioSource = {
            id: sourceId,
            kind: "archive",
            url: playableUrl(loaded.audioUrl),
            name: loaded.creditLabel,
            archiveCredit: {
              label: loaded.creditLabel,
              url: loaded.creditUrl,
              mosque: archiveRef.mosque,
              year: archiveRef.year,
            },
            availableTimings: loaded.timings,
          };
          const hydrated = timingsToSegments(wanted, sourceId, { clipId: nextSegmentId("clip") });
          setLoadingStatus(null);
          setTimelineProject({
            surahNumber,
            sources: [source],
            segments: hydrated,
            title: `${getSurah(surahNumber)?.nameSimple ?? `Surah ${surahNumber}`} · ${loaded.creditLabel}`,
            preserveBackground: true,
            sameProject: true,
          });
        } catch (err) {
          if (alive) {
            setLoadingStatus(null);
            setAudioErr(
              err instanceof Error
                ? err.message
                : "Archive recitation failed to load. Pick another year or reciter.",
            );
          }
        }
      })();
      return () => {
        alive = false;
      };
    }

    (async () => {
      setAudioErr(null);
      setLoadingStatus("Loading recitation…");
      try {
        const data = await getChapterAudio(config.reciterId, surahNumber);
        if (!alive) return;
        const chosenSet = new Set(selectedAyahs);
        const filtered =
          chosenSet.size > 0
            ? data.timings.filter((t) => chosenSet.has(t.number))
            : data.timings;
        const trim = { startWord, endWord };
        const trimmable = canTrim(filtered, trim);
        const timed = trimmable ? trimTimings(filtered, trim) : filtered;
        const reciter = getReciter(config.reciterId);
        const surah = getSurah(surahNumber);
        const sourceId = nextSegmentId("src");
        const source: StudioSource = {
          id: sourceId,
          kind: "reciter",
          url: playableUrl(data.audioUrl),
          name: `${surah?.nameSimple ?? `Surah ${surahNumber}`} (${reciter ? reciterLabel(reciter) : "Reciter"})`,
          reciterId: config.reciterId,
          availableTimings: data.timings,
        };
        const hydrated = timingsToSegments(timed, sourceId, {
          clipId: nextSegmentId("clip"),
          startWord: trimmable ? startWord : null,
          endWord: trimmable ? endWord : null,
        });
        setLoadingStatus(null);
        setTimelineProject({
          surahNumber,
          sources: [source],
          segments: hydrated,
          preserveBackground: true,
          sameProject: true,
        });
      } catch {
        if (alive) {
          setLoadingStatus(null);
          setAudioErr("Reciter audio failed to load. Pick another reciter.");
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [
    surahNumber,
    segments.length,
    customAudio,
    config.reciterId,
    config.archiveRecitation,
    selectedAyahs,
    startWord,
    endWord,
    setTimelineProject,
  ]);

  // Every surah represented on the timeline (supports multi-surah & combined clips).
  const surahsKey = useMemo(() => {
    const nums = new Set<number>();
    for (const seg of segments) nums.add(seg.surah);
    if (nums.size === 0 && surahNumber) nums.add(surahNumber);
    return [...nums].filter(Boolean).sort((a, b) => a - b).join(",");
  }, [segments, surahNumber]);

  const surahIds = useMemo(
    () => (surahsKey ? surahsKey.split(",").map(Number) : []),
    [surahsKey],
  );
  const wordsBySurah = useManySurahWords(surahIds);

  // Translations of every surah on the timeline.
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

  const ayahByKey = useMemo(
    () => new Map([...(wordsBySurah?.values() ?? [])].flat().map((a) => [a.verseKey, a])),
    [wordsBySurah],
  );

  // Playable URLs for every source referenced by the timeline.
  const audioUrls = useMemo(() => {
    const urls: Record<string, string> = {};
    for (const src of Object.values(sources)) {
      urls[src.id] = playableUrl(src.url);
    }
    return urls;
  }, [sources]);

  const sourceDurations = useMemo(() => {
    const map = new Map<string, number>();
    for (const src of Object.values(sources)) {
      if (src.durationMs && src.durationMs > 0) map.set(src.id, src.durationMs);
    }
    return map;
  }, [sources]);

  // Build visual screens in exact timeline order (preserves repeats & combined clips).
  const screens = useMemo(() => {
    const spoken = new Map(Object.values(sources).map((source) => [source.id, source.spoken ?? []]));
    if (config.textSplit === "phrase") {
      return buildPhraseScreens(segments, { ayahs: ayahByKey, translations: translationMap, spoken });
    }
    return buildScreens(
      segments.map((seg) => {
        const ayah = ayahByKey.get(seg.verseKey);
        const timing: VerseTiming = {
          verseKey: seg.verseKey,
          number: seg.ayah,
          startMs: seg.startMs,
          endMs: seg.endMs,
          words: seg.words,
        };
        return {
          timing,
          words: ayah?.words,
          end: ayah?.end,
          arabic: ayahText(ayah, seg.startWord, seg.endWord),
          translation: translationMap?.get(seg.verseKey),
          heard: heardWords(seg, { spoken }),
          fromWord: seg.startWord,
          toWord: seg.endWord,
          surah: seg.surah,
          sourceId: seg.sourceId,
          segmentId: seg.id,
          clipId: seg.clipId,
        };
      }),
      { preserveOrder: true },
    );
  }, [segments, sources, config.textSplit, ayahByKey, translationMap]);

  const compiledTimeline = useMemo(() => {
    const inputs: TimelineScreenInput[] = screens.map((s) => ({
      verseKey: s.verseKey,
      surah: s.surah ?? 1,
      number: s.number,
      startMs: s.startMs,
      endMs: s.endMs,
      sourceId: s.sourceId ?? Object.keys(sources)[0] ?? "primary",
      segmentId: s.segmentId ?? s.verseKey,
      clipId: s.clipId,
      continues: s.continues,
      wordTimes: config.highlightWords ? s.wordTimes : undefined,
    }));
    return compileTimeline(inputs, config.fades, sourceDurations);
  }, [screens, sources, config.fades, config.highlightWords, sourceDurations]);

  const captions = useMemo(
    () => captionTracks(screens, compiledTimeline.compiledEntries, config.translationId),
    [screens, compiledTimeline, config.translationId],
  );

  const backgroundRuns = useMemo(
    () => placeBackgrounds(config.backgrounds, compiledTimeline.durationMs, config.loopBackgrounds),
    [config.backgrounds, config.loopBackgrounds, compiledTimeline.durationMs],
  );

  const displayVerses = useMemo<DisplayVerse[]>(
    () =>
      screens.map(({ number, verseKey, surah, arabic, arabicWords, scriptWords, translation }) => ({
        number,
        verseKey,
        arabic,
        ...scriptArabic(arabicWords, scriptWords, config.arabicScript),
        translation,
        reference: `${getSurah(surah ?? 0)?.nameSimple ?? ""} ${verseKey}`.trim(),
      })),
    [screens, config.arabicScript],
  );

  // Stop-point review only applies to a clean single-surah contiguous passage.
  const passageSummarySegments = useMemo(
    () =>
      segmentsOfTimings(
        segments.map((s) => ({
          verseKey: s.verseKey,
          number: s.ayah,
          startMs: s.startMs,
          endMs: s.endMs,
        })),
      ),
    [segments],
  );
  const singlePassage =
    passageSummarySegments.length === 1 && Object.keys(sources).length <= 1;
  const primarySurah = surahNumber ? getSurah(surahNumber) : getSurah(segments[0]?.surah ?? 0);
  const surahWords = singlePassage && primarySurah ? (wordsBySurah?.get(primarySurah.number) ?? null) : null;
  const passage = useMemo(() => {
    if (!singlePassage || segments.length === 0) return null;
    return passageOf(
      segments.map((s) => s.ayah),
      { startWord: segments[0].startWord ?? null, endWord: segments.at(-1)?.endWord ?? null },
    );
  }, [singlePassage, segments]);
  const review = useMemo(
    () => (passage && surahWords?.length ? reviewPassage(surahWords, passage) : null),
    [passage, surahWords],
  );
  const primarySource = Object.values(sources)[0];
  const postSubject = useMemo<PostSubject>(() => {
    const reciter = primarySource?.kind === "reciter" ? getReciter(primarySource.reciterId ?? 0) : undefined;
    return {
      passage: passageSummarySegments.map(segmentReference).join(", "),
      translation: [...new Set(displayVerses.map(({ translation }) => translation).filter(Boolean))].join(" "),
      reciter: reciter?.name ?? null,
    };
  }, [primarySource, passageSummarySegments, displayVerses]);
  const timedAyahs = useMemo(
    () => new Set((primarySource?.availableTimings ?? []).map((t) => t.number)),
    [primarySource],
  );
  const hasTimingsFor = (range: PassageRange) =>
    timedAyahs.has(range.fromAyah) && timedAyahs.has(range.toAyah);

  const handleSeek = useCallback((ms: number) => {
    setSeekRequest((prev) => ({ ms, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  useStudioShortcuts();
  useBrandKit();

  const showBackgrounds = () => {
    setInspectorTab("style");
    requestAnimationFrame(() =>
      document.getElementById(BACKGROUND_SECTION_ID)?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };

  if (!hasProject) {
    return <StudioEmptyState />;
  }

  const loading = (segments.length === 0 && Boolean(loadingStatus)) || !wordsBySurah;
  const ready = displayVerses.length > 0 && compiledTimeline.durationMs > 0 && Object.keys(audioUrls).length > 0;
  const headingText =
    passageSummarySegments.length > 1
      ? segmentsLabel(passageSummarySegments)
      : primarySurah?.nameSimple ?? "Studio";
  const eyebrowText =
    passageSummarySegments.length > 1
      ? `${passageSummarySegments.length} passages`
      : primarySurah
        ? `Surah ${primarySurah.number}`
        : "Project";

  function handleGenerate() {
    if (!ready) return;
    const primaryUrl = Object.values(audioUrls)[0];
    if (!primaryUrl) return;
    const fileBase = (title || headingText || "ayahtv-recitation").replace(/[^\w-]+/g, "");
    const exportTimeline = config.showEndScreen ? { ...compiledTimeline, endScreenMs: END_SCREEN_MS } : compiledTimeline;
    setExportInput({
      config,
      audioUrl: primaryUrl,
      audioUrls,
      background: backgroundRuns[0]?.background ?? null,
      // Runs are decoded a frame at a time, at full size. A single looping video otherwise sits in memory, made smaller.
      backgroundRuns:
        backgroundRuns.length > 1 || (config.resolution === "2160p" && backgroundRuns[0]?.background?.type === "video")
          ? backgroundRuns
          : undefined,
      verses: displayVerses,
      timeline: exportTimeline,
      compiledTimeline: exportTimeline,
      fileName: `${fileBase || "recitation"}.mp4`,
    });
    window.history.pushState(window.history.state, "", EXPORT_HASH);
    setExportOpen(true);
  }

  return (
    <div className="flex flex-col lg:h-[calc(100dvh-3.5rem)] lg:overflow-hidden">
      {/* Studio top bar */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-bg-soft px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={singlePassage && primarySurah && !isCustom ? `/surah/${primarySurah.number}` : "/"}
            className="flex shrink-0 items-center gap-1.5 text-sm text-muted transition-colors hover:text-fg"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            Back
          </Link>
          <span className="h-4 w-px bg-border" />
          <span className="truncate text-sm font-medium text-fg">
            {title || headingText}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <SaveControl title={title || headingText} />
          <HelpTourButton onClick={() => setGuidesOpen(true)} label="Guides" />
          <div data-tour="studio-export">
            <Button
              variant="primary"
              size="sm"
              disabled={!ready}
              onClick={handleGenerate}
            >
              Export video
            </Button>
          </div>
        </div>
      </header>

      {/* Main editor area (Center Preview + Right Inspector) */}
      <div className="flex flex-1 flex-col lg:min-h-0 lg:flex-row">
        {/* Preview stage */}
        <main className="flex flex-1 items-center justify-center bg-bg/60 p-4 sm:p-5 lg:min-h-0">
          {loading ? (
            <div className="flex flex-col items-center gap-3 text-muted">
              <Spinner className="h-6 w-6" />
              <span className="text-sm">{audioErr ?? loadingStatus ?? "Loading recitation…"}</span>
            </div>
          ) : ready ? (
            <div data-tour="studio-preview" className="w-full">
              <StudioPreview
                verses={displayVerses}
                timeline={compiledTimeline}
                backgroundRuns={backgroundRuns}
                isCovered={exportOpen}
                audioUrls={audioUrls}
                sceneMs={sceneMs}
                onSceneMsChange={setSceneMs}
                playing={playing}
                onPlayingChange={setPlaying}
                onSourceDuration={setSourceDuration}
                seekRequest={seekRequest}
              />
            </div>
          ) : (
            <div className="max-w-sm space-y-3 text-center text-muted">
              <p className="text-sm">
                {audioErr ??
                  "No timing data for this selection. Pick another reciter or add ayahs on the timeline."}
              </p>
            </div>
          )}
        </main>

        {/* Right Inspector */}
        <aside className="flex w-full flex-col border-t border-border bg-bg-soft lg:min-h-0 lg:w-[370px] lg:border-l lg:border-t-0">
          <div className="flex-1 overflow-y-auto p-4 lg:min-h-0">
            <ControlPanel
              tab={inspectorTab}
              onTabChange={setInspectorTab}
              eyebrow={eyebrowText}
              heading={headingText}
              selectedCount={segments.length}
              estimateMs={compiledTimeline.durationMs}
              isCustom={isCustom}
              sources={Object.values(sources)}
            />
          </div>
          <PassageWarnings
            problemsOnly
            review={review}
            passage={passage}
            onApply={setPassage}
            canApply={hasTimingsFor}
            className="shrink-0 border-t border-border px-3 py-1"
          />
        </aside>
      </div>

      {/* Bottom NLE Timeline Dock */}
      {segments.length > 0 && (
        <TimelineDock
          timeline={compiledTimeline}
          sources={sources}
          ayahByKey={ayahByKey}
          sceneMs={sceneMs}
          onSeek={handleSeek}
          backgroundRuns={backgroundRuns}
          onAddBackground={showBackgrounds}
          onOpenClipsTab={() => setInspectorTab("clips")}
        />
      )}

      <ExportPage open={exportOpen} onClose={closeExport} input={exportInput} subject={postSubject} captions={captions} />

      <Modal open={guidesOpen} onClose={() => setGuidesOpen(false)} title="Guides">
        <ul className="space-y-1 p-3">
          {STUDIO_GUIDES.map((option) => (
            <li key={option.id}>
              <button
                type="button"
                onClick={() => {
                  setGuidesOpen(false);
                  setGuide(option);
                  setTourOpen(true);
                }}
                className="w-full rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/[0.06]"
              >
                <span className="block text-sm font-medium text-fg">{option.label}</span>
                <span className="block text-xs text-muted">{option.summary}</span>
              </button>
            </li>
          ))}
        </ul>
      </Modal>

      <GuidedTour
        key={guide.id}
        steps={guide.steps}
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        onEnterStep={handleTourStep}
        storageKey={STUDIO_TOUR_KEY}
        label="Studio guided tour"
      />
    </div>
  );
}
