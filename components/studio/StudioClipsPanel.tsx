"use client";

import { useRef, useState } from "react";
import type { AlignmentResult, StudioSource } from "@/lib/types";
import { useStudio, type StoredClipSuggestion } from "@/lib/store";
import { findClips, type ClipLength } from "@/lib/clips/score";
import { analyseRecitation, downloadRecitation, extractSpeechPieces } from "@/lib/clips/media";
import { clipToSegments, nextSegmentId, timingsToSegments } from "@/lib/clips/to-segments";
import {
  DEFAULT_RECITER_ID,
  getChapterAudio,
  getChapterVerses,
  getReciters,
  getSurah,
  getSurahs,
  reciterLabel,
} from "@/lib/quran/api";
import { parseVerseKey } from "@/lib/quran/segments";
import { proxied } from "@/lib/proxy-hosts";
import { localMediaFor, registerLocalMedia } from "@/lib/render/media";
import { clamp, formatTimestamp } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/controls";
import { Spinner } from "@/components/ui/Modal";
import { ClipLengthPicker, DEFAULT_CLIP_LENGTH } from "@/components/clips/ClipLengthPicker";

const CLIP_COUNT = 6;

/**
 * Integrated Clips & Combine panel inside the Studio right inspector.
 * Lets users discover best clips in the active recording, switch or combine
 * clips onto the timeline, or append another reciter passage / uploaded file.
 */
export function StudioClipsPanel({ primarySource }: { primarySource: StudioSource | null }) {
  const clipSuggestions = useStudio((s) => s.clipSuggestions);
  const setClipSuggestions = useStudio((s) => s.setClipSuggestions);
  const replaceSegments = useStudio((s) => s.replaceSegments);
  const appendClip = useStudio((s) => s.appendClip);

  const [clipLength, setClipLength] = useState<ClipLength>(DEFAULT_CLIP_LENGTH);
  const [finding, setFinding] = useState(false);
  const [findError, setFindError] = useState<string | null>(null);

  // Append from Quran.com reciter state
  const [addSurah, setAddSurah] = useState(1);
  const [addFrom, setAddFrom] = useState(1);
  const [addTo, setAddTo] = useState(7);
  const [addReciterId, setAddReciterId] = useState(DEFAULT_RECITER_ID);
  const [addingReciter, setAddingReciter] = useState(false);

  // Append from local audio/video upload state
  const [uploading, setUploading] = useState(false);
  const [combineError, setCombineError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const surahs = getSurahs();
  const reciters = getReciters();
  const chosenSurah = getSurah(addSurah) ?? surahs[0];

  function handleSelectAddSurah(num: number) {
    setAddSurah(num);
    const meta = getSurah(num);
    setAddFrom(1);
    setAddTo(Math.min(meta?.versesCount ?? 1, 7));
  }

  async function findBestClipsInCurrentSource() {
    if (!primarySource || primarySource.availableTimings.length === 0) return;
    setFinding(true);
    setFindError(null);
    try {
      const hasWords = primarySource.availableTimings.some((v) => v.words && v.words.length > 0);
      if (!hasWords) {
        throw new Error("This recording has no word-level timings yet. Choose another reciter or upload audio.");
      }

      let blob: Blob | undefined = localMediaFor(primarySource.url);
      if (!blob) {
        blob = await downloadRecitation(primarySource.url, `${primarySource.name}.mp3`);
      }
      const { track } = await analyseRecitation(blob);

      // Group availableTimings into contiguous surah passages.
      const passages: Array<{ surah: number; verses: typeof primarySource.availableTimings }> = [];
      for (const verse of primarySource.availableTimings) {
        const surah = parseVerseKey(verse.verseKey).surah;
        const last = passages[passages.length - 1];
        if (last && last.surah === surah) last.verses.push(verse);
        else passages.push({ surah, verses: [verse] });
      }
      const uniqueSurahs = [...new Set(passages.map((p) => p.surah))];
      const wordLists = await Promise.all(
        uniqueSurahs.map(async (s) => [s, await getChapterVerses(s, { words: true })] as const),
      );
      const wordsBySurah = new Map(wordLists);

      const found = findClips({
        passages: passages.map((p) => ({
          surah: p.surah,
          verses: p.verses,
          stops: wordsBySurah.get(p.surah) ?? [],
        })),
        track,
        length: clipLength,
        count: CLIP_COUNT,
      });

      const stored: StoredClipSuggestion[] = found.map((clip) => ({
        clip,
        sourceId: primarySource.id,
        passageVerses: passages[clip.source]?.verses ?? primarySource.availableTimings,
      }));
      setClipSuggestions(stored);
      if (stored.length === 0) {
        setFindError("No clips of this length matched proper stopping points. Try another length.");
      }
    } catch (err) {
      setFindError(err instanceof Error ? err.message : "Could not find clips in this recording.");
    } finally {
      setFinding(false);
    }
  }

  function loadSuggestion(item: StoredClipSuggestion) {
    const segs = clipToSegments(item.clip, item.passageVerses, item.sourceId);
    if (segs.length === 0) return;
    const surah = getSurah(item.clip.surah);
    replaceSegments(
      segs,
      surah ? `${surah.nameSimple} ${segs[0].ayah} to ${segs[segs.length - 1].ayah}` : undefined,
    );
  }

  function appendSuggestion(item: StoredClipSuggestion) {
    const segs = clipToSegments(item.clip, item.passageVerses, item.sourceId);
    if (segs.length === 0) return;
    appendClip({ segments: segs });
  }

  async function appendFromReciter() {
    setAddingReciter(true);
    setCombineError(null);
    try {
      const { audioUrl, timings } = await getChapterAudio(addReciterId, addSurah);
      const selected = timings.filter((t) => t.number >= addFrom && t.number <= addTo);
      if (selected.length === 0) {
        throw new Error("This reciter has no timing data for those ayahs.");
      }
      const sourceId = nextSegmentId("src");
      const newSource: StudioSource = {
        id: sourceId,
        kind: "reciter",
        url: proxied(audioUrl),
        name: `${chosenSurah.nameSimple} (${reciters.find((r) => r.id === addReciterId)?.name ?? "Reciter"})`,
        reciterId: addReciterId,
        availableTimings: timings,
      };
      const added = timingsToSegments(selected, sourceId, { clipId: nextSegmentId("clip") });
      appendClip({ source: newSource, segments: added });
    } catch (err) {
      setCombineError(err instanceof Error ? err.message : "Could not load that passage.");
    } finally {
      setAddingReciter(false);
    }
  }

  async function appendUploadedFile(file: File | null) {
    if (!file) return;
    setUploading(true);
    setCombineError(null);
    try {
      const objectUrl = URL.createObjectURL(file);
      registerLocalMedia(objectUrl, file);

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
      if (timings.length === 0) throw new Error("No Quran ayahs were detected in that audio.");

      const sourceId = nextSegmentId("src");
      const newSource: StudioSource = {
        id: sourceId,
        kind: "custom",
        url: objectUrl,
        name: file.name,
        availableTimings: timings,
      };
      const added = timingsToSegments(timings, sourceId, { clipId: nextSegmentId("clip") });
      appendClip({ source: newSource, segments: added });
    } catch (err) {
      setCombineError(err instanceof Error ? err.message : "Could not import that clip.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-6">
      {/* Suggested clips from current recording */}
      <div className="space-y-3">
        <Eyebrow>Find clips in this recording</Eyebrow>
        <ClipLengthPicker value={clipLength} onChange={setClipLength} />
        <Button
          size="sm"
          variant="gold"
          className="w-full"
          disabled={!primarySource || finding}
          onClick={() => void findBestClipsInCurrentSource()}
        >
          {finding && <Spinner className="h-3.5 w-3.5" />}
          {clipSuggestions.length > 0 ? "Re-scan for clips" : "Find best clips"}
        </Button>
        {findError && <p className="text-xs text-red-300">{findError}</p>}

        {clipSuggestions.length > 0 && (
          <ul className="space-y-2">
            {clipSuggestions.map((item, idx) => {
              const surah = getSurah(item.clip.surah);
              const { fromAyah, toAyah } = item.clip.passage;
              const durSec = ((item.clip.endMs - item.clip.startMs) / 1000).toFixed(1);
              return (
                <li
                  key={`${item.clip.startMs}-${item.clip.endMs}-${idx}`}
                  className="space-y-2 rounded-xl border border-border bg-surface p-3"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-xs font-medium text-fg">
                      <span className="mr-1.5 font-display text-gold">{idx + 1}</span>
                      {surah?.nameSimple ?? `Surah ${item.clip.surah}`}{" "}
                      {fromAyah === toAyah ? fromAyah : `${fromAyah} to ${toAyah}`}
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-muted">{durSec}s</span>
                  </div>
                  <div className="text-[11px] tabular-nums text-faint">
                    {formatTimestamp(item.clip.startMs)} to {formatTimestamp(item.clip.endMs)}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="secondary" className="flex-1 text-xs" onClick={() => loadSuggestion(item)}>
                      Use this clip
                    </Button>
                    <Button size="sm" variant="emerald" className="flex-1 text-xs" onClick={() => appendSuggestion(item)}>
                      + Join to video
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Combine with another passage or uploaded recording */}
      <div className="space-y-3 border-t border-border pt-5">
        <Eyebrow>Join another clip to this video</Eyebrow>
        {combineError && (
          <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-2 text-xs text-red-300">
            {combineError}
          </p>
        )}

        <div className="space-y-2.5 rounded-xl border border-border bg-surface p-3">
          <div className="text-xs font-medium text-fg">Append from a reciter</div>
          <select
            aria-label="Reciter for combined clip"
            value={addReciterId}
            onChange={(e) => setAddReciterId(Number(e.target.value))}
            className="w-full rounded-lg border border-border bg-surface-2 px-2.5 py-2 text-xs text-fg outline-none"
          >
            {reciters.map((r) => (
              <option key={r.id} value={r.id} className="bg-bg-soft">
                {reciterLabel(r)}
              </option>
            ))}
          </select>
          <select
            aria-label="Surah for combined clip"
            value={addSurah}
            onChange={(e) => handleSelectAddSurah(Number(e.target.value))}
            className="w-full rounded-lg border border-border bg-surface-2 px-2.5 py-2 text-xs text-fg outline-none"
          >
            {surahs.map((s) => (
              <option key={s.number} value={s.number} className="bg-bg-soft">
                {s.number}. {s.nameSimple}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-[11px] text-muted">
              From ayah
              <input
                type="number"
                min={1}
                max={chosenSurah.versesCount}
                value={addFrom}
                onChange={(e) => {
                  const v = clamp(Number(e.target.value) || 1, 1, chosenSurah.versesCount);
                  setAddFrom(v);
                  if (addTo < v) setAddTo(v);
                }}
                className="w-full rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-xs text-fg outline-none"
              />
            </label>
            <label className="space-y-1 text-[11px] text-muted">
              To ayah
              <input
                type="number"
                min={addFrom}
                max={chosenSurah.versesCount}
                value={addTo}
                onChange={(e) =>
                  setAddTo(clamp(Number(e.target.value) || addFrom, addFrom, chosenSurah.versesCount))
                }
                className="w-full rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-xs text-fg outline-none"
              />
            </label>
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="w-full"
            disabled={addingReciter}
            onClick={() => void appendFromReciter()}
          >
            {addingReciter && <Spinner className="h-3.5 w-3.5" />}
            + Append to timeline
          </Button>
        </div>

        <div className="space-y-2 rounded-xl border border-border bg-surface p-3">
          <div className="text-xs font-medium text-fg">Upload and append audio or video</div>
          <p className="text-[11px] text-muted">
            Detects ayahs automatically and joins them onto the end of your timeline.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,video/*"
            disabled={uploading}
            onChange={(e) => void appendUploadedFile(e.target.files?.[0] ?? null)}
            className="hidden"
          />
          <Button
            size="sm"
            variant="secondary"
            className="w-full"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploading ? (
              <>
                <Spinner className="h-3.5 w-3.5" /> Detecting and appending…
              </>
            ) : (
              "+ Upload clip to combine"
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
