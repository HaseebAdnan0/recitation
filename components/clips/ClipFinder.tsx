"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AlignmentResult, VerseTiming } from "@/lib/types";
import type { FeatureTrack } from "@/lib/clips/features";
import { findClips, type Clip, type ClipLength } from "@/lib/clips/score";
import { analyseRecitation, cutClipAudio, extractSpeechAudio } from "@/lib/clips/media";
import { offsetTimings } from "@/lib/render/timing";
import { getSurah, getSurahs } from "@/lib/quran/api";
import { useStudio } from "@/lib/store";
import { useSurahWords } from "@/hooks/useSurahWords";
import { clamp, cn, range } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Eyebrow, Segmented } from "@/components/ui/controls";
import { Spinner } from "@/components/ui/Modal";
import { ClipCard } from "@/components/clips/ClipCard";

type LengthKey = "short" | "medium" | "long";

const LENGTHS: Record<LengthKey, ClipLength> = {
  short: { minSec: 15, maxSec: 30 },
  medium: { minSec: 30, maxSec: 60 },
  long: { minSec: 60, maxSec: 90 },
};
const LENGTH_OPTIONS: Array<{ value: LengthKey; label: string; sub: string }> = [
  { value: "short", label: "Short", sub: "15–30s" },
  { value: "medium", label: "Medium", sub: "30–60s" },
  { value: "long", label: "Long", sub: "60–90s" },
];
const CLIP_COUNT = 6;
/** Keep a little audio after the last word so the reciter's voice can ring out. */
const CLIP_TAIL_MS = 300;
const DETECT_SURAH = 0;

type Step = "extract" | "transcribe" | "analyse";
const STEP_LABEL: Record<Step, string> = {
  extract: "Extracting the audio",
  transcribe: "Transcribing and matching ayahs",
  analyse: "Listening for intensity, melody and flow",
};

interface Analysis {
  surah: number;
  verses: VerseTiming[];
  track: FeatureTrack;
  warnings: string[];
  provider: AlignmentResult["provider"];
}

async function requestAlignment(audio: File, manual: { surah: number; from: number; to: number } | null) {
  const body = new FormData();
  body.set("audio", audio);
  if (manual) {
    body.set("surah", String(manual.surah));
    body.set("from", String(manual.from));
    body.set("to", String(manual.to));
  }
  const res = await fetch("/api/align", { method: "POST", body });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? `Transcription failed (${res.status})`);
  }
  return (await res.json()) as AlignmentResult;
}

/** Upload a long recitation, find its strongest moments, and open them as clips. */
export function ClipFinder() {
  const router = useRouter();
  const setCustomProject = useStudio((s) => s.setCustomProject);
  const surahs = getSurahs();

  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [surahChoice, setSurahChoice] = useState(DETECT_SURAH);
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(1);
  const [length, setLength] = useState<LengthKey>("medium");

  const [working, setWorking] = useState(false);
  const [progress, setProgress] = useState<Record<Step, number>>({ extract: 0, transcribe: 0, analyse: 0 });
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [opening, setOpening] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const stopAtRef = useRef(0);

  useEffect(() => {
    return () => {
      if (fileUrl) URL.revokeObjectURL(fileUrl);
    };
  }, [fileUrl]);

  const surahWords = useSurahWords(analysis?.surah ?? null);
  const clips = useMemo<Clip[]>(() => {
    if (!analysis || !surahWords) return [];
    return findClips({
      verses: analysis.verses,
      stops: surahWords,
      track: analysis.track,
      length: LENGTHS[length],
      count: CLIP_COUNT,
    });
  }, [analysis, surahWords, length]);

  /** Transcription reports no progress, so it shows half-full and pulsing while it runs. */
  const transcribing = progress.extract >= 1 && progress.transcribe < 1;
  const stepFill = (step: Step) =>
    step === "transcribe" ? (progress.transcribe >= 1 ? 1 : transcribing ? 0.5 : 0) : progress[step];

  const chosenSurah = surahChoice === DETECT_SURAH ? undefined : getSurah(surahChoice);
  const detectedSurah = analysis ? getSurah(analysis.surah) : undefined;

  function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0] ?? null;
    setFile(picked);
    setFileUrl(picked ? URL.createObjectURL(picked) : null);
    setAnalysis(null);
    setError(null);
  }

  function chooseSurah(n: number) {
    setSurahChoice(n);
    setFrom(1);
    setTo(getSurah(n)?.versesCount ?? 1);
  }

  async function analyse() {
    if (!file) return;
    setWorking(true);
    setError(null);
    setAnalysis(null);
    setProgress({ extract: 0, transcribe: 0, analyse: 0 });
    const manual = chosenSurah ? { surah: chosenSurah.number, from, to } : null;

    try {
      const alignment = extractSpeechAudio(file, (p) => setProgress((s) => ({ ...s, extract: p }))).then(
        (speech) => {
          setProgress((s) => ({ ...s, extract: 1 }));
          return requestAlignment(speech, manual);
        },
      );
      const features = analyseRecitation(file, (p) => setProgress((s) => ({ ...s, analyse: p })));
      const [aligned, { track }] = await Promise.all([alignment, features]);
      setProgress({ extract: 1, transcribe: 1, analyse: 1 });
      if (!aligned.passage) throw new Error("The recitation could not be matched to a surah.");
      setAnalysis({
        surah: aligned.passage.surah,
        verses: aligned.verses,
        track,
        warnings: aligned.warnings ?? [],
        provider: aligned.provider,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setWorking(false);
    }
  }

  function stopPreview() {
    audioRef.current?.pause();
    setPlaying(null);
  }

  function preview(index: number, clip: Clip) {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing === index) {
      stopPreview();
      return;
    }
    stopAtRef.current = clip.endMs / 1000;
    audio.currentTime = clip.startMs / 1000;
    void audio.play().then(() => setPlaying(index)).catch(() => setPlaying(null));
  }

  function onTimeUpdate() {
    const audio = audioRef.current;
    if (audio && playing !== null && audio.currentTime >= stopAtRef.current) stopPreview();
  }

  async function openInStudio(index: number, clip: Clip) {
    if (!file || !analysis || !detectedSurah) return;
    setOpening(index);
    try {
      const audioBlob = await cutClipAudio(file, clip.startMs, clip.endMs + CLIP_TAIL_MS);
      const { fromAyah, toAyah, startWord, endWord } = clip.passage;
      const timings = offsetTimings(
        analysis.verses.filter((v) => v.number >= fromAyah && v.number <= toAyah),
        clip.startMs,
      );
      stopPreview();
      setCustomProject({
        surahNumber: analysis.surah,
        ayahs: range(fromAyah, toAyah),
        audio: { kind: "custom", url: URL.createObjectURL(audioBlob), name: `${detectedSurah.nameSimple} clip` },
        timings,
        title: `${detectedSurah.nameSimple} ${fromAyah}–${toAyah}`,
        startWord,
        endWord,
      });
      router.push("/studio");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not prepare this clip.");
      setOpening(null);
    }
  }

  return (
    <div className="space-y-8">
      <section className="card space-y-5 p-5">
        <div className="space-y-2">
          <Eyebrow>Recitation (audio or video)</Eyebrow>
          <input
            type="file"
            accept="audio/*,video/*"
            onChange={pickFile}
            disabled={working}
            className="block w-full text-sm text-muted file:mr-4 file:rounded-lg file:border-0 file:bg-surface-2 file:px-4 file:py-2 file:text-sm file:text-fg"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
          <div className="space-y-2">
            <Eyebrow>Surah</Eyebrow>
            <select
              value={surahChoice}
              onChange={(e) => chooseSurah(Number(e.target.value))}
              disabled={working}
              className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-fg outline-none"
            >
              <option value={DETECT_SURAH}>Detect automatically</option>
              {surahs.map((s) => (
                <option key={s.number} value={s.number}>
                  {s.number}. {s.nameSimple}
                </option>
              ))}
            </select>
          </div>
          {chosenSurah && (
            <>
              <div className="space-y-2">
                <Eyebrow>From ayah</Eyebrow>
                <input
                  type="number"
                  min={1}
                  max={chosenSurah.versesCount}
                  value={from}
                  onChange={(e) => setFrom(clamp(Number(e.target.value) || 1, 1, chosenSurah.versesCount))}
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-fg outline-none"
                />
              </div>
              <div className="space-y-2">
                <Eyebrow>To ayah</Eyebrow>
                <input
                  type="number"
                  min={from}
                  max={chosenSurah.versesCount}
                  value={to}
                  onChange={(e) => setTo(clamp(Number(e.target.value) || from, from, chosenSurah.versesCount))}
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-fg outline-none"
                />
              </div>
            </>
          )}
        </div>

        <div className="space-y-2">
          <Eyebrow>Clip length</Eyebrow>
          <Segmented options={LENGTH_OPTIONS} value={length} onChange={setLength} />
        </div>

        <div className="flex items-center justify-end gap-3">
          {error && <p className="mr-auto text-sm text-red-300">{error}</p>}
          <Button variant="gold" onClick={analyse} disabled={!file || working}>
            {working && <Spinner />}
            Find clips
          </Button>
        </div>
      </section>

      {working && (
        <section className="card space-y-3 p-5">
          {(Object.keys(STEP_LABEL) as Step[]).map((step) => (
            <div key={step} className="space-y-1.5">
              <div className="flex justify-between text-xs text-muted">
                <span>{STEP_LABEL[step]}</span>
                {step !== "transcribe" && <span>{Math.round(progress[step] * 100)}%</span>}
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-surface-2">
                <div
                  className={cn(
                    "h-full rounded-full bg-emerald transition-[width]",
                    step === "transcribe" && transcribing && "animate-pulse",
                  )}
                  style={{ width: `${Math.round(stepFill(step) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </section>
      )}

      {analysis && detectedSurah && (
        <section className="space-y-4">
          <header className="space-y-1">
            <h2 className="font-display text-2xl text-fg">
              {detectedSurah.nameSimple}
              <span className="ml-2 text-base text-muted">
                ayahs {analysis.verses[0]?.number}–{analysis.verses.at(-1)?.number}
              </span>
            </h2>
            <p className="text-xs text-faint">
              Clips start and end only where a stop is sound: ayah ends without a لا sign, or a pause sign
              mid-ayah (flagged).
            </p>
          </header>

          {analysis.warnings.map((warning) => (
            <p key={warning} className="rounded-lg border border-gold/30 bg-gold/5 px-3 py-2 text-xs text-gold">
              {warning}
            </p>
          ))}

          {analysis.provider === "mock" ? (
            <p className="text-sm text-muted">
              Finding clips needs word timings from automatic transcription. Set ASSEMBLYAI_API_KEY on the
              server and try again.
            </p>
          ) : !surahWords ? (
            <div className="flex items-center gap-2 text-sm text-muted">
              <Spinner /> Loading the ayah text…
            </div>
          ) : clips.length === 0 ? (
            <p className="text-sm text-muted">
              No clip of this length starts and ends at a sound stopping point. Try another length.
            </p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {clips.map((clip, index) => (
                <ClipCard
                  key={`${clip.startMs}-${clip.endMs}`}
                  rank={index + 1}
                  clip={clip}
                  surah={detectedSurah}
                  playing={playing === index}
                  opening={opening === index}
                  onPreview={() => preview(index, clip)}
                  onOpen={() => openInStudio(index, clip)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {fileUrl && (
        <audio ref={audioRef} src={fileUrl} onTimeUpdate={onTimeUpdate} onPause={() => setPlaying(null)} hidden />
      )}
    </div>
  );
}
