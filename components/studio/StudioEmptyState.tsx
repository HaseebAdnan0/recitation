"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { AlignmentResult, StudioSource } from "@/lib/types";
import { useStudio } from "@/lib/store";
import { extractSpeechPieces, videoPoster } from "@/lib/clips/media";
import { nextSegmentId, timingsToSegments } from "@/lib/clips/to-segments";
import { getSurah, getSurahs } from "@/lib/quran/api";
import { registerLocalMedia } from "@/lib/render/media";
import { clamp, range } from "@/lib/utils";
import { Button, buttonClass } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/controls";
import { Spinner } from "@/components/ui/Modal";
import { ReciterSelect } from "@/components/ui/ReciterSelect";
import { ArchiveYearSelect } from "@/components/ui/ArchiveYearSelect";
import { GuidedTour, HelpTourButton, type TourStep } from "@/components/tour/GuidedTour";

const LAUNCHER_TOUR_KEY = "ayahtv-launcher-tour-v1";
const LAUNCHER_TOUR_STEPS: TourStep[] = [
  {
    target: "launcher-surah",
    title: "Start from any surah",
    body: "Pick a reciter or a Makkah or Madinah Taraweeh year, choose your ayahs, and open them straight on the timeline.",
  },
  {
    target: "launcher-upload",
    title: "Use your own recording",
    body: "Upload any audio or video file. AyahTV detects every surah, ayah, and repeat automatically and keeps your full recording.",
  },
  {
    target: "launcher-clips",
    title: "Find short clips",
    body: "Have a long recitation? Open Clip Finder to pick the strongest short moments for reels and shorts.",
  },
];

/**
 * Shown when a user visits `/studio` directly without having staged a surah
 * or clip yet. Centralizes starting from a surah, uploading audio/video, or
 * opening the Clip Finder.
 */
export function StudioEmptyState() {
  const beginSurah = useStudio((s) => s.beginSurah);
  const setSelectedAyahs = useStudio((s) => s.setSelectedAyahs);
  const setTimelineProject = useStudio((s) => s.setTimelineProject);

  const surahs = getSurahs();
  const [surahNum, setSurahNum] = useState(1);
  const [fromAyah, setFromAyah] = useState(1);
  const [toAyah, setToAyah] = useState(7);

  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tourOpen, setTourOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const chosen = getSurah(surahNum) ?? surahs[0];

  function pickSurah(num: number) {
    setSurahNum(num);
    const meta = getSurah(num);
    setFromAyah(1);
    setToAyah(Math.min(meta?.versesCount ?? 1, 7));
  }

  function startFromSurah() {
    beginSurah(surahNum);
    setSelectedAyahs(range(fromAyah, toAyah));
  }

  async function startFromUpload(file: File | null) {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const url = URL.createObjectURL(file);
      registerLocalMedia(url, file);
      const pieces = await extractSpeechPieces(file);
      const body = new FormData();
      for (const piece of pieces) {
        body.append("audio", piece.audio);
        body.append("offsetMs", String(piece.offsetMs));
      }
      const res = await fetch("/api/align", { method: "POST", body });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "Automatic transcription failed. Try again.");
      }
      const aligned = (await res.json()) as AlignmentResult;
      const timings = aligned.passages?.flatMap((p) => p.verses) ?? aligned.verses;
      if (timings.length === 0) throw new Error("No Quran ayahs were detected in that recording.");

      const sourceId = nextSegmentId("src");
      const source: StudioSource = {
        id: sourceId,
        kind: "custom",
        url,
        name: file.name,
        availableTimings: timings,
      };
      const segments = timingsToSegments(timings, sourceId, { clipId: nextSegmentId("clip") });
      let background = undefined;
      if (file.type.startsWith("video/")) {
        const poster = await videoPoster(file, segments[0].startMs / 1000).catch(() => null);
        if (poster) {
          background = {
            id: `video-${sourceId}`,
            source: "upload" as const,
            type: "video" as const,
            previewImage: poster.dataUrl,
            url,
            width: poster.width,
            height: poster.height,
            syncOffsetSec: 0,
          };
        }
      }

      setTimelineProject({
        surahNumber: segments[0].surah,
        sources: [source],
        segments,
        title: file.name.replace(/\.[^.]+$/, ""),
        background,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load that file.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-5 py-12 sm:px-8">
      <div className="space-y-2 text-center">
        <div className="flex items-center justify-center gap-2">
          <Eyebrow>Studio</Eyebrow>
          <HelpTourButton onClick={() => setTourOpen(true)} />
        </div>
        <h1 className="font-display text-3xl text-fg sm:text-4xl">Start a recitation video</h1>
        <p className="mx-auto max-w-xl text-sm text-muted">
          Choose a surah and reciter, upload your own audio or video to auto-detect ayahs, or open
          the clip finder to pick the strongest moments.
        </p>
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="mt-8 grid gap-5 md:grid-cols-2">
        {/* Start from surah */}
        <section data-tour="launcher-surah" className="card flex flex-col justify-between space-y-4 p-5">
          <div className="space-y-4">
            <Eyebrow>Choose a surah</Eyebrow>
            <div className="space-y-2">
              <span className="text-xs text-muted">Reciter or Haramain Taraweeh by year</span>
              <ReciterSelect />
              <ArchiveYearSelect />
            </div>
            <div className="space-y-2">
              <span className="text-xs text-muted">Surah</span>
              <select
                value={surahNum}
                onChange={(e) => pickSurah(Number(e.target.value))}
                className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-fg outline-none"
              >
                {surahs.map((s) => (
                  <option key={s.number} value={s.number} className="bg-bg-soft">
                    {s.number}. {s.nameSimple} ({s.nameEnglish})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs text-muted">
                From ayah
                <input
                  type="number"
                  min={1}
                  max={chosen.versesCount}
                  value={fromAyah}
                  onChange={(e) => {
                    const v = clamp(Number(e.target.value) || 1, 1, chosen.versesCount);
                    setFromAyah(v);
                    if (toAyah < v) setToAyah(v);
                  }}
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-fg outline-none"
                />
              </label>
              <label className="space-y-1 text-xs text-muted">
                To ayah
                <input
                  type="number"
                  min={fromAyah}
                  max={chosen.versesCount}
                  value={toAyah}
                  onChange={(e) =>
                    setToAyah(clamp(Number(e.target.value) || fromAyah, fromAyah, chosen.versesCount))
                  }
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-fg outline-none"
                />
              </label>
            </div>
          </div>
          <Button variant="gold" className="w-full" onClick={startFromSurah}>
            Open on timeline
          </Button>
        </section>

        {/* Upload audio/video or open Clip Finder */}
        <section className="card flex flex-col justify-between space-y-4 p-5">
          <div data-tour="launcher-upload" className="space-y-4">
            <Eyebrow>Upload your recording</Eyebrow>
            <p className="text-sm leading-relaxed text-muted">
              Drop or select an audio or video file. AyahTV detects every surah, ayah, and repeat
              automatically, keeps the full original recording, and opens it on the timeline.
            </p>
            <input
              ref={fileRef}
              type="file"
              accept="audio/*,video/*"
              disabled={uploading}
              onChange={(e) => void startFromUpload(e.target.files?.[0] ?? null)}
              className="hidden"
            />
            <Button
              variant="emerald"
              className="w-full"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              {uploading ? (
                <>
                  <Spinner className="h-4 w-4" /> Detecting ayahs…
                </>
              ) : (
                "Upload audio or video"
              )}
            </Button>
          </div>
          <div data-tour="launcher-clips" className="space-y-2 border-t border-border pt-4">
            <p className="text-xs text-faint">
              Want AyahTV to score and suggest the best short clips from a long recording first?
            </p>
            <Link href="/clips" className={buttonClass({ variant: "secondary", size: "md", className: "w-full" })}>
              Open Clip Finder
            </Link>
          </div>
        </section>
      </div>

      <GuidedTour
        steps={LAUNCHER_TOUR_STEPS}
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        storageKey={LAUNCHER_TOUR_KEY}
        label="Studio start guide"
      />
    </main>
  );
}
