"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnalysisSteps, NO_PROGRESS, type AnalysisStep } from "@/components/clips/AnalysisSteps";
import { ClipCard } from "@/components/clips/ClipCard";
import { ClipLengthPicker, DEFAULT_CLIP_LENGTH } from "@/components/clips/ClipLengthPicker";
import { BatchProgress } from "@/components/studio/BatchExport";
import { Button } from "@/components/ui/Button";
import { Eyebrow, Toggle } from "@/components/ui/controls";
import { Dropdown } from "@/components/ui/Dropdown";
import { MessageText } from "@/components/ui/MessageText";
import { Spinner } from "@/components/ui/Modal";
import { useAiUsage } from "@/hooks/useAiUsage";
import { useBatchExport } from "@/hooks/useBatchExport";
import { useChapterTranslations } from "@/hooks/useChapterTranslations";
import { useClipPreview } from "@/hooks/useClipPreview";
import { useRecordingFile } from "@/hooks/useRecordingFile";
import { useManySurahWords } from "@/hooks/useSurahWords";
import { billedMinutes } from "@/lib/align/pieces";
import { jobsForVideos } from "@/lib/batch/jobs";
import { analyseUpload, type Analysis } from "@/lib/clips/analyse-upload";
import { durationMsOf } from "@/lib/clips/media";
import { findSalahClips, salahStretches } from "@/lib/clips/salah";
import type { Clip, ClipLength } from "@/lib/clips/score";
import { clipsProject, recordingSource, recordingVideo, segmentsOfClip } from "@/lib/clips/studio-project";
import { masjidLook } from "@/lib/masjid/look";
import type { Masjid } from "@/lib/masjid/masjid";
import { getSurah } from "@/lib/quran/api";
import { END_SCREEN_MS } from "@/lib/render/timing";
import { DEFAULT_CONFIG, useStudio } from "@/lib/store";
import type { AspectRatio } from "@/lib/types";
import { quotaMessage } from "@/lib/usage/limits";
import { range } from "@/lib/utils";

const STEPS: AnalysisStep[] = ["extract", "transcribe", "analyse"];
const SIZES: Array<{ value: AspectRatio; label: string }> = [
  { value: "9:16", label: "9:16" },
  { value: "16:9", label: "16:9" },
  { value: "1:1", label: "1:1" },
  { value: "4:5", label: "4:5" },
];
const SELECT_LABELS = { on: "Selected", off: "Select" };

const clipKey = ({ startMs, endMs }: Clip) => `${startMs}-${endMs}`;
const messageOf = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

/** From one salah recording to the clips ticked, each with the masjid's branding. */
export function SalahClips({ masjid }: { masjid: Masjid }) {
  const router = useRouter();
  const translationId = useStudio((s) => s.config.translationId);
  const setTimelineProject = useStudio((s) => s.setTimelineProject);
  const updateConfig = useStudio((s) => s.updateConfig);
  const { file, fileUrl, setFile, handToStudio } = useRecordingFile();
  const { audioRef, onPause, isPlaying, positionIn, toggle, seek, stop } = useClipPreview();
  const { usage, refresh: refreshUsage } = useAiUsage();
  const batch = useBatchExport();

  /** Null while the file is being read. */
  const [minutes, setMinutes] = useState<number | null>(null);
  const [progress, setProgress] = useState(NO_PROGRESS);
  const [working, setWorking] = useState(false);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [length, setLength] = useState<ClipLength>(DEFAULT_CLIP_LENGTH);
  const [withFatihah, setWithFatihah] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("9:16");
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [preparing, setPreparing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const surahs = analysis?.passages.map(({ surah }) => surah) ?? [];
  const surahWords = useManySurahWords(surahs);
  const translations = useChapterTranslations(surahs, translationId);
  const stretches = useMemo(
    () => (analysis ? salahStretches(analysis.passages, { withFatihah }) : []),
    [analysis, withFatihah],
  );
  const clips = useMemo(
    () => (analysis && surahWords ? findSalahClips({ stretches, stops: surahWords, track: analysis.track, length }) : []),
    [analysis, surahWords, stretches, length],
  );
  const selected = clips.filter((clip) => selectedKeys.includes(clipKey(clip)));

  const minutesLeft = usage && Math.max(0, usage.limitMinutes - usage.usedMinutes);
  const isOverLimit = minutes !== null && minutesLeft !== null && minutes > minutesLeft;
  const isBusy = working || batch.isRunning;

  async function chooseFile(picked: File | undefined) {
    if (!picked || isBusy) return;
    stop();
    batch.clear();
    setFile(picked);
    setAnalysis(null);
    setSelectedKeys([]);
    setMinutes(null);
    setError(null);
    try {
      setMinutes(billedMinutes(await durationMsOf(picked)));
    } catch {
      setError("This file could not be read. Choose another one.");
    }
  }

  async function findRecitedClips() {
    if (!file) return;
    stop();
    setWorking(true);
    setError(null);
    setAnalysis(null);
    setSelectedKeys([]);
    setProgress(NO_PROGRESS);
    try {
      setAnalysis(
        await analyseUpload(file, {
          feature: "masjidMode",
          onProgress: (step, fraction) => setProgress((all) => ({ ...all, [step]: fraction })),
        }),
      );
    } catch (err) {
      setError(messageOf(err, "Finding the ayahs failed. Try again."));
    } finally {
      setWorking(false);
      refreshUsage();
    }
  }

  function toggleSelected(key: string) {
    setSelectedKeys((keys) => (keys.includes(key) ? keys.filter((other) => other !== key) : [...keys, key]));
  }

  async function makeSelected() {
    if (!file || !fileUrl || !analysis || !surahWords || selected.length === 0) return;
    stop();
    setError(null);
    setPreparing("batch");
    try {
      const source = recordingSource({ file, url: fileUrl }, analysis);
      const look = await masjidLook(masjid, aspectRatio, await recordingVideo(file, fileUrl, selected[0].startMs));
      const videos = selected.map((clip) => segmentsOfClip(clip, stretches, source.id));
      batch.start(
        jobsForVideos(videos, { sizes: [aspectRatio] }).map((job) => ({ ...job, translationId })),
        {
          config: { ...DEFAULT_CONFIG, translationId, ...look },
          audioUrl: fileUrl,
          audioUrls: { [source.id]: fileUrl },
          background: null,
          verses: [],
          timeline: { entries: [], audioStartMs: 0, audioEndMs: 0, durationMs: 0, endScreenMs: END_SCREEN_MS },
        },
        {
          segments: videos.flat(),
          sources: { [source.id]: source },
          ayahs: new Map([...surahWords.values()].flat().map((ayah) => [ayah.verseKey, ayah])),
          translations: null,
        },
      );
    } catch (err) {
      setError(messageOf(err, "Making the clips failed. Try again."));
    } finally {
      setPreparing(null);
    }
  }

  async function openInStudio(clip: Clip) {
    if (!file || !fileUrl || !analysis) return;
    stop();
    setError(null);
    setPreparing(clipKey(clip));
    try {
      const source = recordingSource({ file, url: fileUrl }, analysis);
      const project = clipsProject({ chosen: [clip], suggestions: clips, passages: stretches, source });
      const look = await masjidLook(masjid, aspectRatio, await recordingVideo(file, fileUrl, clip.startMs));
      handToStudio();
      setTimelineProject(project);
      updateConfig(look);
      router.push("/studio");
    } catch (err) {
      setError(messageOf(err, "Preparing this clip failed. Try again."));
      setPreparing(null);
    }
  }

  function translationOf({ surah, passage }: Clip) {
    const byAyah = translations.get(surah);
    return byAyah
      ? range(passage.fromAyah, passage.toAyah).map((number) => ({ number, text: byAyah.get(number) ?? "" }))
      : null;
  }

  return (
    <>
      <section className="card space-y-4 p-5">
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void chooseFile(e.dataTransfer.files[0]);
          }}
          className="flex min-h-28 cursor-pointer items-center justify-center rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted transition-colors focus-within:border-emerald/60 hover:border-border-strong hover:text-fg"
        >
          <span className="min-w-0 truncate">{file?.name ?? "Drop a salah recording, or choose a file"}</span>
          <input
            type="file"
            accept="audio/*,video/*"
            aria-label="Salah recording"
            disabled={isBusy}
            onChange={(e) => {
              void chooseFile(e.target.files?.[0]);
              e.target.value = "";
            }}
            className="sr-only"
          />
        </label>
        {file && (
          <div className="flex flex-wrap items-center justify-end gap-3">
            {minutes !== null && (
              <p className="me-auto text-sm text-muted">
                {isOverLimit && usage ? (
                  <MessageText text={quotaMessage(minutesLeft, usage.limitMinutes, usage.isShared)} />
                ) : (
                  `Uses ${minutes} ${minutes === 1 ? "minute" : "minutes"}${minutesLeft === null ? "" : ` of the ${minutesLeft.toLocaleString("en-US")} left this month`}`
                )}
              </p>
            )}
            <Button variant="gold" disabled={isBusy || minutes === null || isOverLimit} onClick={() => void findRecitedClips()}>
              {working && <Spinner />}
              Find clips
            </Button>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-300">
            <MessageText text={error} />
          </p>
        )}
      </section>

      {working && <AnalysisSteps steps={STEPS} progress={progress} />}

      {batch.items.length > 0 && (
        <section className="card overflow-hidden">
          <BatchProgress batch={batch} />
        </section>
      )}

      {analysis?.unavailable && <p className="text-sm text-muted">{analysis.unavailable}</p>}

      {analysis && !analysis.unavailable && batch.items.length === 0 && (
        <section className="space-y-4">
          <div className="card space-y-4 p-5">
            <ClipLengthPicker value={length} onChange={setLength} allowWhole />
            <Toggle label="Include Al-Fatihah" checked={withFatihah} onChange={setWithFatihah} />
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-2">
                <Eyebrow>Size</Eyebrow>
                <Dropdown label="Size" options={SIZES} value={aspectRatio} onChange={setAspectRatio} className="w-28" />
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  disabled={clips.length === 0}
                  onClick={() => setSelectedKeys(selected.length === clips.length ? [] : clips.map(clipKey))}
                >
                  {clips.length > 0 && selected.length === clips.length ? "Clear" : "Select all"}
                </Button>
                <Button
                  variant="primary"
                  disabled={selected.length === 0 || preparing !== null}
                  onClick={() => void makeSelected()}
                >
                  {preparing === "batch" && <Spinner />}
                  {selected.length === 1 ? "Make 1 clip" : `Make ${selected.length} clips`}
                </Button>
              </div>
            </div>
          </div>

          {analysis.warnings.map((warning) => (
            <p key={warning} className="rounded-lg border border-gold/30 bg-gold/5 px-3 py-2 text-xs text-gold">
              {warning}
            </p>
          ))}

          {!surahWords ? (
            <div className="flex justify-center py-8 text-muted">
              <Spinner />
            </div>
          ) : clips.length === 0 ? (
            <p className="text-sm text-muted">No clips of this length. Choose another length.</p>
          ) : (
            <div className="grid items-start gap-4 md:grid-cols-2">
              {clips.map((clip, index) => {
                const key = clipKey(clip);
                return (
                  <ClipCard
                    key={key}
                    rank={index + 1}
                    clip={clip}
                    surah={getSurah(clip.surah)!}
                    playing={isPlaying(key)}
                    positionMs={positionIn(key)}
                    opening={preparing === key}
                    selected={selectedKeys.includes(key)}
                    onToggleSelect={() => toggleSelected(key)}
                    selectLabels={SELECT_LABELS}
                    translation={translationOf(clip)}
                    onPlay={() => toggle(key, clip)}
                    onSeek={(positionMs) => seek(key, clip, positionMs)}
                    onOpen={() => void openInStudio(clip)}
                  />
                );
              })}
            </div>
          )}
        </section>
      )}

      {fileUrl && <audio ref={audioRef} src={fileUrl} onPause={onPause} hidden />}
    </>
  );
}
