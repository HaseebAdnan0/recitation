"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnalysisSteps, NO_PROGRESS, type AnalysisStep } from "@/components/clips/AnalysisSteps";
import { CaptionRow } from "@/components/lectures/CaptionRow";
import { TranslationPicker } from "@/components/studio/TranslationPicker";
import { Button, buttonClass } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/controls";
import { Dropdown } from "@/components/ui/Dropdown";
import { MessageText } from "@/components/ui/MessageText";
import { Spinner } from "@/components/ui/Modal";
import { PlanTag } from "@/components/ui/PlanTag";
import { useAiUsage } from "@/hooks/useAiUsage";
import { useAyahLibrary } from "@/hooks/useAyahLibrary";
import { useBrandKit } from "@/hooks/useBrandKit";
import { usePlan } from "@/hooks/usePlanConfig";
import { useRecordingFile } from "@/hooks/useRecordingFile";
import { useVideoExport } from "@/hooks/useVideoExport";
import { billedMinutes } from "@/lib/align/pieces";
import { durationMsOf } from "@/lib/clips/media";
import { recordingVideo } from "@/lib/clips/studio-project";
import { surahOf, type LectureCaption } from "@/lib/lectures/captions";
import { captionLecture } from "@/lib/lectures/request";
import { captionsToSrt, type CaptionTrack } from "@/lib/lectures/srt";
import { captionScreens, lectureExport } from "@/lib/lectures/video";
import { planAllows } from "@/lib/plans/plans";
import { DEFAULT_TRANSLATION_ID, getTranslation } from "@/lib/quran/api";
import { languageLabel } from "@/lib/quran/languages";
import { DEFAULT_CONFIG, useStudio } from "@/lib/store";
import type { AspectRatio } from "@/lib/types";
import { quotaMessage } from "@/lib/usage/limits";

const STEPS: AnalysisStep[] = ["extract", "transcribe"];
const SIZES: Array<{ value: AspectRatio; label: string }> = [
  { value: "16:9", label: "16:9" },
  { value: "9:16", label: "9:16" },
  { value: "1:1", label: "1:1" },
  { value: "4:5", label: "4:5" },
];
const CAPTION_SIZE = 40;
const VIDEO_OVERLAY = 0.35;

const languageOfTranslation = (id: number) => languageLabel(getTranslation(id)?.languageName ?? "");
const messageOf = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);
const baseName = (file: File) => file.name.replace(/\.[^.]+$/, "");

function saveText(text: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/x-subrip;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** Captions for a lecture or khutbah, for plans that have them. */
export function LectureCaptions() {
  if (planAllows(usePlan(), "lectureCaptions")) return <LectureCaptioner />;
  return (
    <section className="card flex flex-wrap items-center justify-between gap-3 p-5">
      <p className="flex items-center gap-2 text-sm text-fg">
        Captions for lectures and khutbahs <PlanTag feature="lectureCaptions" />
      </p>
      <Link href="/pricing" className={buttonClass({ variant: "primary" })}>
        See plans
      </Link>
    </section>
  );
}

function LectureCaptioner() {
  const { file, fileUrl, setFile } = useRecordingFile();
  const { usage, refresh: refreshUsage } = useAiUsage();
  useBrandKit();
  const brandKit = useStudio((s) => s.brandKit);
  const video = useVideoExport();
  const mediaRef = useRef<HTMLVideoElement>(null);

  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [output, setOutput] = useState<CaptionTrack>("translated");
  const [working, setWorking] = useState(false);
  const [progress, setProgress] = useState(NO_PROGRESS);
  const [captions, setCaptions] = useState<LectureCaption[] | null>(null);
  /** The translation the captions were made with, or null for Arabic only. */
  const [madeWith, setMadeWith] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [translationId, setTranslationId] = useState(DEFAULT_TRANSLATION_ID);
  const [videoTrack, setVideoTrack] = useState<CaptionTrack>("translated");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");

  const surahs = useMemo(
    () => (captions ?? []).flatMap(({ quote, suggestions = [] }) => [quote, ...suggestions].flatMap((q) => (q ? [surahOf(q)] : []))),
    [captions],
  );
  const library = useAyahLibrary(surahs, madeWith ?? translationId);
  const isTranslating = output === "translated";
  const madeLanguage = madeWith === null ? null : languageOfTranslation(madeWith);

  const minutes = durationMs === null ? null : billedMinutes(durationMs) * (isTranslating ? 2 : 1);
  const minutesLeft = usage && Math.max(0, usage.limitMinutes - usage.usedMinutes);
  const isOverLimit = minutes !== null && minutesLeft !== null && minutes > minutesLeft;
  const isVideoBusy = ["preparing", "rendering", "encoding"].includes(video.status);
  const isBusy = working || isVideoBusy;
  const toCheck = captions?.filter(({ suggestions }) => suggestions?.length).length ?? 0;
  const outputs: Array<{ value: CaptionTrack; label: string }> = [
    { value: "arabic", label: "Arabic" },
    { value: "translated", label: `Arabic and ${languageOfTranslation(translationId)}` },
  ];
  const tracks: Array<{ value: CaptionTrack; label: string }> = [
    { value: "arabic", label: "Arabic" },
    ...(madeLanguage ? [{ value: "translated" as const, label: `Arabic and ${madeLanguage}` }] : []),
  ];
  const shownTrack = madeLanguage ? videoTrack : "arabic";

  async function chooseFile(picked: File | undefined) {
    if (!picked || isBusy) return;
    video.reset();
    setFile(picked);
    setCaptions(null);
    setDurationMs(null);
    setNotice(null);
    setError(null);
    try {
      setDurationMs(await durationMsOf(picked));
    } catch {
      setError("This file could not be read. Choose another one.");
    }
  }

  async function makeCaptions() {
    if (!file) return;
    setWorking(true);
    setError(null);
    setNotice(null);
    setCaptions(null);
    setProgress(NO_PROGRESS);
    try {
      const result = await captionLecture(file, {
        translationId: isTranslating ? translationId : null,
        onExtracted: (fraction) => setProgress((all) => ({ ...all, extract: fraction })),
      });
      setCaptions(result.captions);
      setMadeWith(result.isTranslated ? translationId : null);
      setNotice(result.warning ?? null);
    } catch (err) {
      setError(messageOf(err, "Captioning failed. Try again."));
    } finally {
      setWorking(false);
      refreshUsage();
    }
  }

  function updateCaption(next: LectureCaption) {
    setCaptions((all) => all?.map((caption) => (caption.id === next.id ? next : caption)) ?? null);
  }

  function play({ startMs }: LectureCaption) {
    const media = mediaRef.current;
    if (!media) return;
    media.currentTime = startMs / 1000;
    void media.play().catch(() => {});
  }

  function download(track: CaptionTrack) {
    if (!file || !captions) return;
    setError(null);
    try {
      const languages = track === "translated" && madeLanguage ? `arabic-${madeLanguage.toLowerCase()}` : "arabic";
      saveText(captionsToSrt(captions, track, library), `${baseName(file)}.${languages}.srt`);
    } catch (err) {
      setError(messageOf(err, "Making the captions file failed. Try again."));
    }
  }

  async function makeVideo() {
    if (!file || !fileUrl || !captions || durationMs === null) return;
    setError(null);
    try {
      const screens = captionScreens(captions, shownTrack, library, durationMs);
      const background = await recordingVideo(file, fileUrl, captions[0]?.startMs ?? 0);
      const config = {
        ...DEFAULT_CONFIG,
        aspectRatio,
        branding: brandKit ?? null,
        translationId: madeWith ?? translationId,
        translationSize: CAPTION_SIZE,
        highlightWords: false,
        showEndScreen: false,
        overlayOpacity: background ? VIDEO_OVERLAY : DEFAULT_CONFIG.overlayOpacity,
      };
      await video.start(
        lectureExport({ screens, config, audioUrl: fileUrl, background, fileName: `${baseName(file)} captioned.mp4` }),
      );
    } catch (err) {
      setError(messageOf(err, "Making the video failed. Try again."));
    }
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
          <span className="min-w-0 truncate">{file?.name ?? "Drop an Arabic lecture or khutbah, or choose a file"}</span>
          <input
            type="file"
            accept="audio/*,video/*"
            aria-label="Lecture recording"
            disabled={isBusy}
            onChange={(e) => {
              void chooseFile(e.target.files?.[0]);
              e.target.value = "";
            }}
            className="sr-only"
          />
        </label>
        {file && (
          <div className="flex flex-wrap items-center justify-end gap-4">
            {minutes !== null && (
              <p className="me-auto text-sm text-muted">
                {isOverLimit && usage ? (
                  <MessageText text={quotaMessage(minutesLeft, usage.limitMinutes, usage.isShared)} />
                ) : (
                  `Uses ${minutes} ${minutes === 1 ? "minute" : "minutes"}${minutesLeft === null ? "" : ` of the ${minutesLeft.toLocaleString("en-US")} left this month`}`
                )}
              </p>
            )}
            <Dropdown label="Captions" options={outputs} value={output} onChange={setOutput} className="w-56" />
            {isTranslating && <TranslationPicker value={translationId} onChange={setTranslationId} className="w-64" />}
            <Button variant="gold" disabled={isBusy || minutes === null || isOverLimit} onClick={() => void makeCaptions()}>
              {working && <Spinner />}
              Make captions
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

      {fileUrl && (
        <video
          ref={mediaRef}
          src={fileUrl}
          controls
          hidden={!captions}
          className={file?.type.startsWith("video/") ? "max-h-96 w-full rounded-xl bg-black" : "h-12 w-full"}
        />
      )}

      {captions && (
        <section className="space-y-4">
          {notice && <p className="rounded-lg border border-gold/30 bg-gold/5 px-3 py-2 text-xs text-gold">{notice}</p>}
          <div className="card flex flex-wrap items-end gap-3 p-5">
            <div className="ms-auto flex flex-wrap gap-2">
              {tracks.map(({ value, label }) => (
                <Button key={value} variant="secondary" onClick={() => download(value)}>
                  {label} SRT
                </Button>
              ))}
            </div>
          </div>

          <div className="card flex flex-wrap items-end gap-3 p-5">
            {madeLanguage && (
              <div className="space-y-2">
                <Eyebrow>Captions</Eyebrow>
                <Dropdown label="Captions" options={tracks} value={shownTrack} onChange={setVideoTrack} className="w-48" />
              </div>
            )}
            <div className="space-y-2">
              <Eyebrow>Size</Eyebrow>
              <Dropdown label="Size" options={SIZES} value={aspectRatio} onChange={setAspectRatio} className="w-28" />
            </div>
            <div className="ms-auto flex items-center gap-2">
              {isVideoBusy && (
                <span className="text-xs tabular-nums text-muted">{Math.round(video.progress * 100)}%</span>
              )}
              {isVideoBusy ? (
                <Button variant="ghost" onClick={video.cancel}>
                  Cancel
                </Button>
              ) : (
                <Button variant="primary" disabled={working} onClick={() => void makeVideo()}>
                  Make video
                </Button>
              )}
              {video.resultUrl && file && (
                <a href={video.resultUrl} download={`${baseName(file)} captioned.mp4`} className={buttonClass({ variant: "gold" })}>
                  Download video
                </a>
              )}
            </div>
            {video.error && <p className="w-full text-sm text-red-300">{video.error}</p>}
          </div>

          {toCheck > 0 && (
            <p className="text-sm text-gold">
              {toCheck === 1 ? "1 caption to check" : `${toCheck} captions to check`}
            </p>
          )}
          <ol className="card divide-y divide-border px-5">
            {captions.map((caption) => (
              <CaptionRow
                key={caption.id}
                caption={caption}
                library={library}
                translationLanguage={madeLanguage}
                onChange={updateCaption}
                onPlay={() => play(caption)}
              />
            ))}
          </ol>
        </section>
      )}
    </>
  );
}
