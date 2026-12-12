"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AlignmentResult, BackgroundAsset, RecitedPassage, SpokenWord, StudioSource, SurahMeta } from "@/lib/types";
import type { FeatureTrack } from "@/lib/clips/features";
import { findClips, type Clip, type ClipLength } from "@/lib/clips/score";
import { spanAllowed, type RangeMode, type TimeRange } from "@/lib/clips/ranges";
import { analyseRecitation, downloadRecitation, extractSpeechPieces, videoPoster, type SpeechPiece } from "@/lib/clips/media";
import { clipToSegments, nextSegmentId } from "@/lib/clips/to-segments";
import { proxied } from "@/lib/proxy-hosts";
import { registerLocalMedia } from "@/lib/render/media";
import {
  DEFAULT_RECITER_ID,
  getChapterAudio,
  getChapterTranslation,
  getReciters,
  getSurah,
  getSurahs,
} from "@/lib/quran/api";
import type { AyahSegment } from "@/lib/quran/segments";
import { useStudio } from "@/lib/store";
import { useManySurahWords } from "@/hooks/useSurahWords";
import { clamp, cn, range } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Eyebrow, Segmented } from "@/components/ui/controls";
import { Spinner } from "@/components/ui/Modal";
import { pathWithParams, useUrlParams } from "@/hooks/useUrlParams";
import { ShareLink } from "@/components/ui/ShareLink";
import { ShareClipAudio } from "@/components/clips/ShareClipAudio";
import { ClipCard, type TranslatedAyah } from "@/components/clips/ClipCard";
import { RangePicker } from "@/components/clips/RangePicker";
import { ClipLengthPicker, DEFAULT_CLIP_LENGTH } from "@/components/clips/ClipLengthPicker";
import { MessageText } from "@/components/ui/MessageText";
import { GuidedTour, HelpTourButton, type TourStep } from "@/components/tour/GuidedTour";

const CLIPS_TOUR_KEY = "ayahtv-clips-tour-v1";
const CLIPS_TOUR_STEPS: TourStep[] = [
  {
    target: "clips-source",
    title: "1. Pick your recording",
    body: "Upload your own audio or video file, or pick a built-in reciter from the library.",
  },
  {
    target: "clips-length",
    title: "2. Choose clip length",
    body: "Pick how long you want each short clip to be, from quick reels to longer passages.",
  },
  {
    target: "clips-range",
    title: "3. Focus on any part (optional)",
    body: "Search the whole recording, or narrow down to specific minutes inside a long prayer.",
  },
  {
    target: "clips-find",
    title: "4. Open or combine in Studio",
    body: "AyahTV finds complete passages at proper stopping points. You can open one clip or combine several, and your full recording stays intact so you can extend any edge later.",
  },
];

type Source = "upload" | "reciter";

const SOURCE_OPTIONS: Array<{ value: Source; label: string }> = [
  { value: "upload", label: "Upload a file" },
  { value: "reciter", label: "Choose a reciter" },
];
const FIRST_SURAH = 1;
const CLIP_COUNT = 6;
/** Shortest clip hand adjustment allows. */
const MIN_CLIP_MS = 1000;
const DETECT_SURAH = 0;

type Step = "download" | "extract" | "transcribe" | "analyse";
const STEPS: Record<Source, Step[]> = {
  upload: ["extract", "transcribe", "analyse"],
  reciter: ["download", "analyse"],
};
const NO_PROGRESS: Record<Step, number> = { download: 0, extract: 0, transcribe: 0, analyse: 0 };
const STEP_LABEL: Record<Step, string> = {
  download: "Downloading the recitation",
  extract: "Extracting the audio",
  transcribe: "Transcribing and matching ayahs",
  analyse: "Analysing the audio",
};

interface Analysis {
  /** Every passage recited, in recording order. */
  passages: RecitedPassage[];
  spoken?: SpokenWord[];
  track: FeatureTrack;
  warnings: string[];
  /** Why no clips can be cut, when word timings are missing. */
  unavailable?: string;
}

async function requestAlignment(pieces: SpeechPiece[], manual: AyahSegment | null) {
  const body = new FormData();
  for (const piece of pieces) {
    body.append("audio", piece.audio);
    body.append("offsetMs", String(piece.offsetMs));
  }
  if (manual) {
    body.set("segments", JSON.stringify([manual]));
  }
  const res = await fetch("/api/align", { method: "POST", body });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? `Transcription failed (error ${res.status}). Try again.`);
  }
  return (await res.json()) as AlignmentResult;
}

interface ClipSpan {
  startMs: number;
  endMs: number;
}

const clipKey = (clip: ClipSpan) => `${clip.startMs}-${clip.endMs}`;

/** The reciter and ayahs a link asks for. */
function searchFromParams(params: URLSearchParams) {
  const surah = getSurah(Number(params.get("surah")));
  const reciter = getReciters().find(({ id }) => id === Number(params.get("reciter")));
  if (!surah || !reciter) return null;
  const from = clamp(Number(params.get("from")) || 1, 1, surah.versesCount);
  const to = clamp(Number(params.get("to")) || surah.versesCount, from, surah.versesCount);
  return { reciterId: reciter.id, surah: surah.number, from, to };
}

/** Upload a long recitation, find its strongest moments, and open them as clips. */
export function ClipFinder() {
  const router = useRouter();
  const setTimelineProject = useStudio((s) => s.setTimelineProject);
  const translationId = useStudio((s) => s.config.translationId);
  const surahs = getSurahs();
  const reciters = getReciters();

  const [params, setParams] = useUrlParams();
  const [shared] = useState(() => searchFromParams(params));
  const [source, setSource] = useState<Source>(shared ? "reciter" : "upload");
  const [reciterId, setReciterId] = useState(shared?.reciterId ?? DEFAULT_RECITER_ID);
  const [file, setFile] = useState<File | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [surahChoice, setSurahChoice] = useState(shared?.surah ?? DETECT_SURAH);
  const [from, setFrom] = useState(shared?.from ?? 1);
  const [to, setTo] = useState(shared?.to ?? 1);
  const [length, setLength] = useState<ClipLength>(DEFAULT_CLIP_LENGTH);

  const [working, setWorking] = useState(false);
  const [progress, setProgress] = useState(NO_PROGRESS);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [rangeMode, setRangeMode] = useState<RangeMode>("all");
  const [ranges, setRanges] = useState<TimeRange[]>([]);
  /** The clip last played or sought, by its suggestion key, and where in it. */
  const [active, setActive] = useState<{ key: string; positionMs: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [translations, setTranslations] = useState<Map<number, Map<number, string>>>(new Map());
  const [opening, setOpening] = useState<number | "combine" | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [adjusted, setAdjusted] = useState<Record<string, ClipSpan>>({});
  const [tourOpen, setTourOpen] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  // Set once a clip hands the uploaded video to the Studio as its background;
  // from then on the Studio owns the object URL, so it must not be revoked here.
  const handedOffRef = useRef(false);
  const stopAtRef = useRef(0);
  const startAtRef = useRef(0);

  useEffect(() => {
    return () => {
      if (fileUrl && !handedOffRef.current) URL.revokeObjectURL(fileUrl);
    };
  }, [fileUrl]);

  // An uploaded file can't be put in a link, so only a reciter's recording is.
  const isShareable = source === "reciter" && surahChoice !== DETECT_SURAH;
  useEffect(() => {
    setParams(
      isShareable
        ? { reciter: String(reciterId), surah: String(surahChoice), from: String(from), to: String(to) }
        : { reciter: null, surah: null, from: null, to: null },
    );
  }, [isShareable, reciterId, surahChoice, from, to, setParams]);

  const surahWords = useManySurahWords(analysis?.passages.map((p) => p.surah) ?? []);
  const suggestions = useMemo<Clip[]>(() => {
    if (!analysis || !surahWords) return [];
    return findClips({
      passages: analysis.passages.map((p) => ({
        surah: p.surah,
        verses: p.verses,
        stops: surahWords.get(p.surah) ?? [],
      })),
      track: analysis.track,
      length,
      count: CLIP_COUNT,
      allowed: (span) => spanAllowed(span, rangeMode, ranges),
    });
  }, [analysis, surahWords, length, rangeMode, ranges]);
  const clips = suggestions.map((clip) => ({ ...clip, ...adjusted[clipKey(clip)] }));

  const passageSurahs = [...new Set(analysis?.passages.map((p) => p.surah) ?? [])].join(",");
  useEffect(() => {
    if (!passageSurahs) return;
    let cancelled = false;
    const surahNumbers = passageSurahs.split(",").map(Number);
    Promise.all(surahNumbers.map((n) => getChapterTranslation(n, translationId)))
      .then((maps) => {
        if (!cancelled) setTranslations(new Map(surahNumbers.map((n, i) => [n, maps[i]])));
      })
      .catch(() => {
        if (!cancelled) setTranslations(new Map());
      });
    return () => {
      cancelled = true;
    };
  }, [passageSurahs, translationId]);

  function clipTranslation(clip: Clip): TranslatedAyah[] | null {
    const bySurah = translations.get(clip.surah);
    if (!bySurah) return null;
    return range(clip.passage.fromAyah, clip.passage.toAyah).map((number) => ({
      number,
      text: bySurah.get(number) ?? "",
    }));
  }

  /** Transcription reports no progress, so it shows half-full and pulsing while it runs. */
  const transcribing = progress.extract >= 1 && progress.transcribe < 1;
  const stepFill = (step: Step) =>
    step === "transcribe" ? (progress.transcribe >= 1 ? 1 : transcribing ? 0.5 : 0) : progress[step];

  const chosenSurah = surahChoice === DETECT_SURAH ? undefined : getSurah(surahChoice);
  /** What still has to be chosen before clips can be found. */
  const missing =
    source === "upload"
      ? file
        ? null
        : "Choose an audio or video file first."
      : chosenSurah
        ? null
        : "Choose a surah first.";

  function loadFile(picked: File | null) {
    stopPreview();
    setFile(picked);
    handedOffRef.current = false;
    const url = picked ? URL.createObjectURL(picked) : null;
    if (url && picked) registerLocalMedia(url, picked);
    setFileUrl(url);
    setAnalysis(null);
    setAdjusted({});
    setSelectedKeys([]);
    setError(null);
  }

  function chooseSource(next: Source) {
    if (working || next === source) return;
    setSource(next);
    loadFile(null);
    if (next === "reciter" && surahChoice === DETECT_SURAH) chooseSurah(FIRST_SURAH);
  }

  /** Move a suggested clip's edges by hand, within the recording. */
  function adjustClip(suggestion: Clip, { startMs, endMs }: ClipSpan) {
    if (!analysis) return;
    const durationMs = analysis.track.loudnessDb.length * analysis.track.hopSec * 1000;
    const end = Math.min(endMs, durationMs);
    if (end - startMs < MIN_CLIP_MS) return;
    stopPreview();
    setAdjusted((all) => ({ ...all, [clipKey(suggestion)]: { startMs, endMs: end } }));
  }

  function chooseSurah(n: number) {
    setSurahChoice(n);
    setFrom(1);
    setTo(getSurah(n)?.versesCount ?? 1);
  }

  /** Match an uploaded recording to its ayahs, and listen to it. */
  async function analyseUpload(upload: File): Promise<Analysis> {
    const manual = chosenSurah ? { surah: chosenSurah.number, fromAyah: from, toAyah: to } : null;
    const alignment = extractSpeechPieces(upload, (p) => setProgress((s) => ({ ...s, extract: p }))).then(
      (pieces) => {
        setProgress((s) => ({ ...s, extract: 1 }));
        return requestAlignment(pieces, manual);
      },
    );
    const features = analyseRecitation(upload, (p) => setProgress((s) => ({ ...s, analyse: p })));
    const [aligned, { track }] = await Promise.all([alignment, features]);
    const passages =
      aligned.passages ?? (aligned.passage ? [{ ...aligned.passage, verses: aligned.verses }] : []);
    if (passages.length === 0) throw new Error("No surah matches this recitation. Choose the surah and ayahs yourself, then try again.");
    return {
      passages,
      spoken: aligned.spoken,
      track,
      warnings: aligned.warnings ?? [],
      unavailable:
        aligned.provider === "mock"
          ? "Finding clips needs word timings from automatic transcription. Set ASSEMBLYAI_API_KEY on the server and try again."
          : undefined,
    };
  }

  /** Listen to a reciter's recording, whose word timings are already known. */
  async function analyseReciter(surah: SurahMeta): Promise<Analysis> {
    const { audioUrl, timings } = await getChapterAudio(reciterId, surah.number);
    const verses = timings
      .filter((t) => t.number >= from && t.number <= to)
      // Some recordings carry incomplete word entries.
      .map((t) => ({ ...t, words: t.words?.filter((w) => w.length === 3) }));
    if (!verses.some((v) => v.words?.length)) {
      throw new Error("This reciter's recording has no word timings. Choose another reciter.");
    }
    const recording = await downloadRecitation(proxied(audioUrl), `${surah.nameSimple}.mp3`, {
      onProgress: (p) => setProgress((s) => ({ ...s, download: p })),
    });
    setProgress((s) => ({ ...s, download: 1 }));
    loadFile(recording);
    const { track } = await analyseRecitation(recording, (p) => setProgress((s) => ({ ...s, analyse: p })));
    return { passages: [{ surah: surah.number, fromAyah: from, toAyah: to, verses }], track, warnings: [] };
  }

  async function analyse() {
    if (missing) return;
    stopPreview();
    setWorking(true);
    setError(null);
    setAnalysis(null);
    setAdjusted({});
    setSelectedKeys([]);
    setProgress(NO_PROGRESS);
    try {
      setAnalysis(
        source === "reciter" ? await analyseReciter(chosenSurah!) : await analyseUpload(file!),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed. Try again.");
    } finally {
      setWorking(false);
    }
  }

  function stopPreview() {
    audioRef.current?.pause();
    setPlaying(false);
  }

  function positionIn(key: string): number {
    return active?.key === key ? active.positionMs : 0;
  }

  function togglePlay(key: string, clip: Clip) {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing && active?.key === key) {
      stopPreview();
      return;
    }
    const durationMs = clip.endMs - clip.startMs;
    const resumeAt = positionIn(key);
    const positionMs = resumeAt >= durationMs ? 0 : resumeAt;
    startAtRef.current = clip.startMs;
    stopAtRef.current = clip.endMs / 1000;
    audio.currentTime = (clip.startMs + positionMs) / 1000;
    setActive({ key, positionMs });
    void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }

  function seek(key: string, clip: Clip, positionMs: number) {
    const audio = audioRef.current;
    if (playing && active?.key !== key) stopPreview();
    setActive({ key, positionMs });
    if (audio && playing && active?.key === key) audio.currentTime = (clip.startMs + positionMs) / 1000;
  }

  // Checked every frame so playback stops on the clip's last word and the slider moves
  // smoothly. Browsers pause animation frames in hidden tabs, so a timer and
  // `timeupdate` also stop playback there.
  useEffect(() => {
    const audio = audioRef.current;
    if (!playing || !audio) return;
    let frame = 0;
    let timer = 0;
    const check = () => {
      const reachedEnd = audio.currentTime >= stopAtRef.current;
      if (reachedEnd) audio.pause();
      const positionMs = Math.min(audio.currentTime, stopAtRef.current) * 1000 - startAtRef.current;
      setActive((current) => (current ? { ...current, positionMs } : current));
      return reachedEnd;
    };
    const onFrame = () => {
      if (!check()) frame = requestAnimationFrame(onFrame);
    };
    const scheduleStop = () => {
      window.clearTimeout(timer);
      const remainingMs = ((stopAtRef.current - audio.currentTime) * 1000) / (audio.playbackRate || 1);
      timer = window.setTimeout(check, Math.max(0, remainingMs));
    };
    frame = requestAnimationFrame(onFrame);
    scheduleStop();
    audio.addEventListener("timeupdate", check);
    audio.addEventListener("seeked", scheduleStop);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      audio.removeEventListener("timeupdate", check);
      audio.removeEventListener("seeked", scheduleStop);
    };
  }, [playing]);

  /** The uploaded video itself, synced 1:1 with the full uncut recording, or null for audio files. */
  async function clipBackground(clip: Clip): Promise<BackgroundAsset | null> {
    if (!file || !fileUrl || !file.type.startsWith("video/")) return null;
    const poster = await videoPoster(file, clip.startMs / 1000).catch(() => null);
    if (!poster) return null;
    return {
      id: `clip-${clip.startMs}`,
      source: "upload",
      type: "video",
      previewImage: poster.dataUrl,
      url: fileUrl,
      width: poster.width,
      height: poster.height,
      // Keep syncOffsetSec at 0 because timestamps stay in the original recording's coordinate space.
      syncOffsetSec: 0,
    };
  }

  function toggleSelectClip(key: string) {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  }

  /**
   * Open one or more clips in the centralized Studio without cutting or
   * discarding the original recording, so edges can still be extended and
   * other clips combined inside Studio.
   */
  async function openClipsInStudio(chosen: Clip[], marker: number | "combine") {
    if (!file || !fileUrl || !analysis || chosen.length === 0) return;
    setOpening(marker);
    try {
      const sourceId = nextSegmentId("src");
      const durationMs = Math.round(analysis.track.loudnessDb.length * analysis.track.hopSec * 1000);
      const studioSource: StudioSource = {
        id: sourceId,
        kind: source === "reciter" ? "reciter" : "custom",
        url: fileUrl,
        name: file.name,
        reciterId: source === "reciter" ? reciterId : undefined,
        durationMs: durationMs > 0 ? durationMs : undefined,
        availableTimings: analysis.passages.flatMap((p) => p.verses),
        spoken: analysis.spoken,
      };

      const segments = chosen.flatMap((clip) => {
        const passage = analysis.passages[clip.source];
        if (!passage) return [];
        return clipToSegments(clip, passage.verses, sourceId);
      });
      if (segments.length === 0) throw new Error("No ayah is recited between these times.");

      const background = await clipBackground(chosen[0]);
      const storedSuggestions = clips
        .map((clip) => {
          const passage = analysis.passages[clip.source];
          return passage ? { clip, sourceId, passageVerses: passage.verses } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const firstSurah = getSurah(chosen[0].surah);
      const title =
        chosen.length === 1 && firstSurah
          ? `${firstSurah.nameSimple} ${segments[0].ayah} to ${segments[segments.length - 1].ayah}`
          : `${chosen.length} combined clips`;

      stopPreview();
      // Hand ownership of fileUrl to the Studio so unmount cleanup does not revoke it.
      handedOffRef.current = true;
      setTimelineProject({
        surahNumber: chosen[0].surah,
        sources: [studioSource],
        segments,
        title,
        clipSuggestions: storedSuggestions,
        background: background ?? undefined,
      });
      router.push("/studio");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preparing this clip failed. Try again.");
      setOpening(null);
    }
  }

  function openInStudio(index: number, clip: Clip) {
    void openClipsInStudio([clip], index);
  }

  function openCombinedInStudio() {
    const picked = selectedKeys
      .map((key) => {
        const idx = suggestions.findIndex((s) => clipKey(s) === key);
        return idx >= 0 ? clips[idx] : null;
      })
      .filter((c): c is Clip => c !== null);
    if (picked.length === 0) return;
    void openClipsInStudio(picked, "combine");
  }

  return (
    <div className="space-y-8">
      <div className="flex justify-end">
        <HelpTourButton onClick={() => setTourOpen(true)} label="How clips work" />
      </div>

      <section className="card space-y-5 p-5">
        <div data-tour="clips-source" className="space-y-5">
          <Segmented options={SOURCE_OPTIONS} value={source} onChange={chooseSource} />

          {source === "upload" ? (
            <div className="space-y-2">
              <Eyebrow>Recitation (audio or video)</Eyebrow>
              <input
                type="file"
                accept="audio/*,video/*"
                onChange={(e) => loadFile(e.target.files?.[0] ?? null)}
                disabled={working}
                className="block w-full text-sm text-muted file:me-4 file:rounded-lg file:border-0 file:bg-surface-2 file:px-4 file:py-2 file:text-sm file:text-fg"
              />
            </div>
          ) : (
            <div className="space-y-2">
              <Eyebrow>Reciter</Eyebrow>
              <select
                aria-label="Reciter"
                value={reciterId}
                onChange={(e) => setReciterId(Number(e.target.value))}
                disabled={working}
                className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-fg outline-none"
              >
                {reciters.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.style ? `${r.name} (${r.style})` : r.name}
                  </option>
                ))}
              </select>
            </div>
          )}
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
              {source === "upload" && <option value={DETECT_SURAH}>Detect automatically</option>}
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

        <div data-tour="clips-length">
          <ClipLengthPicker value={length} onChange={setLength} />
        </div>

        <div data-tour="clips-range">
          <RangePicker
            mode={rangeMode}
            ranges={ranges}
            onModeChange={setRangeMode}
            onRangesChange={setRanges}
          />
        </div>

        <div className="flex items-center justify-end gap-3">
          {error && <p className="me-auto text-sm text-red-300"><MessageText text={error} /></p>}
          {missing && <p className="text-xs text-muted">{missing}</p>}
          {isShareable && <ShareLink path={() => window.location.pathname + window.location.search} />}
          <div data-tour="clips-find">
            <Button variant="gold" onClick={analyse} disabled={!!missing || working}>
              {working && <Spinner />}
              Find clips
            </Button>
          </div>
        </div>
      </section>

      {working && (
        <section className="card space-y-3 p-5">
          {STEPS[source].map((step) => (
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

      {analysis && (
        <section className="space-y-4">
          <header className="space-y-1">
            <h2 className="font-display text-2xl text-fg">
              {analysis.passages
                .map((p) => `${getSurah(p.surah)?.nameSimple ?? `Surah ${p.surah}`} ${p.fromAyah} to ${p.toAyah}`)
                .join(", ")}
            </h2>
            <p className="text-xs text-faint">
              Each clip is a full thought. Clips start and end only at proper stopping points: the end of an
              ayah without a لا sign, or a pause sign inside an ayah (noted on the clip). A clip never runs
              from one passage into the next.
            </p>
          </header>

          {analysis.warnings.map((warning) => (
            <p key={warning} className="rounded-lg border border-gold/30 bg-gold/5 px-3 py-2 text-xs text-gold">
              {warning}
            </p>
          ))}

          {analysis.unavailable ? (
            <p className="text-sm text-muted">{analysis.unavailable}</p>
          ) : !surahWords ? (
            <div className="flex items-center gap-2 text-sm text-muted">
              <Spinner /> Loading the ayah text…
            </div>
          ) : clips.length === 0 ? (
            <p className="text-sm text-muted">
              No clip of this length starts and ends at a proper stopping point. Choose another length.
            </p>
          ) : (
            <div className="space-y-4">
              {selectedKeys.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald/40 bg-emerald/10 px-4 py-3">
                  <span className="text-sm text-fg">
                    <span className="font-medium text-emerald">{selectedKeys.length}</span>{" "}
                    {selectedKeys.length === 1 ? "clip" : "clips"} selected
                  </span>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setSelectedKeys([])}>
                      Clear
                    </Button>
                    <Button
                      size="sm"
                      variant="emerald"
                      onClick={openCombinedInStudio}
                      disabled={opening !== null}
                    >
                      {opening === "combine" && <Spinner />}
                      {selectedKeys.length > 1
                        ? `Combine ${selectedKeys.length} clips in Studio`
                        : "Open in Studio"}
                    </Button>
                  </div>
                </div>
              )}
              <div className="grid items-start gap-4 md:grid-cols-2">
                {clips.map((clip, index) => {
                  const key = clipKey(suggestions[index]);
                  return (
                    <ClipCard
                      key={key}
                      rank={index + 1}
                      clip={clip}
                      surah={getSurah(clip.surah)!}
                      playing={playing && active?.key === key}
                      positionMs={positionIn(key)}
                      opening={opening === index}
                      selected={selectedKeys.includes(key)}
                      onToggleSelect={() => toggleSelectClip(key)}
                      translation={clipTranslation(clip)}
                      onAdjust={(span) => adjustClip(suggestions[index], span)}
                      onPlay={() => togglePlay(key, clip)}
                      onSeek={(positionMs) => seek(key, clip, positionMs)}
                      onOpen={() => openInStudio(index, clip)}
                      share={
                        isShareable ? (
                          <ShareLink
                            path={() =>
                              pathWithParams({ from: String(clip.passage.fromAyah), to: String(clip.passage.toAyah) })
                            }
                          />
                        ) : (
                          file && <ShareClipAudio file={file} clip={clip} />
                        )
                      }
                    />
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {fileUrl && (
        <audio ref={audioRef} src={fileUrl} onPause={() => setPlaying(false)} hidden />
      )}

      <GuidedTour
        steps={CLIPS_TOUR_STEPS}
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        storageKey={CLIPS_TOUR_KEY}
        label="Clip Finder guide"
      />
    </div>
  );
}
