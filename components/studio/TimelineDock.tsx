"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Ayah, StudioSource, TimelineSegment, VerseTiming } from "@/lib/types";
import type { CompiledTimeline } from "@/lib/render/audio-fades";
import { activeEntryAtSceneMs, sourcePositionAtSceneMs } from "@/lib/render/audio-fades";
import { laneToScene, layoutTimeline, sceneToLane } from "@/lib/render/timeline-layout";
import { useStudio } from "@/lib/store";
import { getSurah, getSurahs } from "@/lib/quran/api";
import { parseVerseKey } from "@/lib/quran/segments";
import { clamp, cn, formatTimestamp } from "@/lib/utils";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { BackgroundBar } from "@/components/studio/BackgroundBar";
import { BackgroundLane } from "@/components/studio/BackgroundLane";
import type { PlacedBackground } from "@/lib/render/backgrounds";
import { Button } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/controls";
import { Modal } from "@/components/ui/Modal";
import { TimestampInput } from "@/components/ui/TimestampInput";

const NUDGE_MS = 200;
/** Neighbouring ayahs' detected times can overlap by this much. */
const TIMING_SLACK_MS = 250;

/** Average width per ayah, so short ayahs stay readable. A long lane scrolls. */
const LANE_PX_PER_AYAH = 200;
/** Where in view the playhead lands when the lane scrolls to it. */
const PLAYHEAD_SCROLL_SHARE = 0.2;
/** Moving further than this in one step is a jump, not playback. */
const PLAYHEAD_JUMP_PX = 40;
/** An ayah can't be split closer than this to either end. */
const MIN_SPLIT_MS = 500;

/** True when some of this ayah's audio is already in the video. */
function isOnTimeline(segments: TimelineSegment[], sourceId: string, timing: VerseTiming): boolean {
  return segments.some(
    (s) =>
      s.sourceId === sourceId &&
      Math.min(s.endMs, timing.endMs) - Math.max(s.startMs, timing.startMs) > TIMING_SLACK_MS,
  );
}

type DockMode = "timeline" | "list";

/** Compute a concise badge for a clip group so combined clips are clearly distinguished. */
function clipBadgeMap(segments: TimelineSegment[]): Map<string, number> {
  const map = new Map<string, number>();
  let next = 1;
  for (const seg of segments) {
    const key = seg.clipId ?? seg.sourceId;
    if (!map.has(key)) map.set(key, next++);
  }
  return map;
}

/** Count how many times each verseKey appears, and which occurrence each segment is. */
function occurrenceLabels(segments: TimelineSegment[]): Map<string, string | null> {
  const totals = new Map<string, number>();
  for (const s of segments) totals.set(s.verseKey, (totals.get(s.verseKey) ?? 0) + 1);
  const seen = new Map<string, number>();
  const labels = new Map<string, string | null>();
  for (const s of segments) {
    const total = totals.get(s.verseKey) ?? 1;
    const count = (seen.get(s.verseKey) ?? 0) + 1;
    seen.set(s.verseKey, count);
    labels.set(s.id, total > 1 ? `×${count}` : null);
  }
  return labels;
}

export function TimelineDock({
  timeline,
  sources,
  ayahByKey,
  sceneMs,
  onSeek,
  backgroundRuns,
  onAddBackground,
  onOpenClipsTab,
}: {
  timeline: CompiledTimeline;
  sources: Record<string, StudioSource>;
  ayahByKey: Map<string, Ayah>;
  sceneMs: number;
  onSeek: (sceneMs: number) => void;
  backgroundRuns: PlacedBackground[];
  onAddBackground: () => void;
  onOpenClipsTab: () => void;
}) {
  const t = useTranslator();
  const segments = useStudio((s) => s.segments);
  const selectedSegmentId = useStudio((s) => s.selectedSegmentId);
  const selectSegment = useStudio((s) => s.selectSegment);
  const selectBackground = useStudio((s) => s.selectBackground);
  const updateSegment = useStudio((s) => s.updateSegment);
  const removeSegment = useStudio((s) => s.removeSegment);
  const addSegment = useStudio((s) => s.addSegment);
  const duplicateSegment = useStudio((s) => s.duplicateSegment);
  const moveSegment = useStudio((s) => s.moveSegment);
  const splitSegment = useStudio((s) => s.splitSegment);
  const undo = useStudio((s) => s.undo);
  const redo = useStudio((s) => s.redo);
  const canUndo = useStudio((s) => s.history.length > 0);
  const canRedo = useStudio((s) => s.future.length > 0);

  const selectedBackground = useStudio((s) => s.config.backgrounds.find(({ id }) => id === s.selectedBackgroundId));

  const [mode, setMode] = useState<DockMode>("timeline");
  const [addOpen, setAddOpen] = useState(false);

  // Add-ayah dialog state
  const surahs = getSurahs();
  const [pickSurah, setPickSurah] = useState(() => segments.at(-1)?.surah ?? 1);
  const [pickAyah, setPickAyah] = useState(() => {
    const last = segments.at(-1);
    const max = getSurah(last?.surah ?? 1)?.versesCount ?? 7;
    return last ? Math.min(max, last.ayah + 1) : 1;
  });

  const trackRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastPlayheadPctRef = useRef(0);
  /** The selected cut, by where it starts in the recording. */
  const [selectedCutMs, setSelectedCutMs] = useState<number | null>(null);

  const layout = useMemo(() => layoutTimeline(timeline, segments, sources), [timeline, segments, sources]);
  const selectedCut =
    (!selectedBackground && layout.cuts.find((cut) => cut.startMs === selectedCutMs)) || null;

  const selectedSegment = useMemo(
    () => segments.find((s) => s.id === selectedSegmentId) ?? segments[0] ?? null,
    [segments, selectedSegmentId],
  );
  const highlightedId = selectedCut || selectedBackground ? null : selectedSegment?.id;
  const selectedIndex = selectedSegment ? segments.findIndex((s) => s.id === selectedSegment.id) : -1;
  const selectedSource = selectedSegment ? sources[selectedSegment.sourceId] : undefined;

  const clipBadges = useMemo(() => clipBadgeMap(segments), [segments]);
  const multiClip = clipBadges.size > 1;
  const repeatBadges = useMemo(() => occurrenceLabels(segments), [segments]);

  // Map each segment to its scene [startMs, endMs] span inside `timeline`.
  const segmentSceneSpan = useMemo(() => {
    const map = new Map<string, { startMs: number; endMs: number }>();
    for (const entry of timeline.compiledEntries) {
      const existing = map.get(entry.segmentId);
      if (!existing) {
        map.set(entry.segmentId, { startMs: entry.sceneStartMs, endMs: entry.sceneEndMs });
      } else {
        existing.startMs = Math.min(existing.startMs, entry.sceneStartMs);
        existing.endMs = Math.max(existing.endMs, entry.sceneEndMs);
      }
    }
    return map;
  }, [timeline]);

  const ayahStartsMs = useMemo(
    () => [...[...segmentSceneSpan.values()].map(({ startMs }) => startMs), timeline.durationMs],
    [segmentSceneSpan, timeline.durationMs],
  );

  // Find adjacent ayahs from the full original recording for one-click extension.
  const adjacentFromRecording = useMemo(() => {
    if (!selectedSegment || !selectedSource) return { prev: null, next: null };
    const avail = selectedSource.availableTimings;
    if (avail.length === 0) return { prev: null, next: null };
    const prev =
      [...avail]
        .reverse()
        .find((t) => t.endMs <= selectedSegment.startMs + TIMING_SLACK_MS && t.startMs < selectedSegment.startMs) ?? null;
    const next =
      avail.find((t) => t.startMs >= selectedSegment.endMs - TIMING_SLACK_MS && t.endMs > selectedSegment.endMs) ?? null;
    const isFree = (t: VerseTiming) => !isOnTimeline(segments, selectedSegment.sourceId, t);
    return {
      prev: prev && isFree(prev) ? prev : null,
      next: next && isFree(next) ? next : null,
    };
  }, [selectedSegment, selectedSource, segments]);

  /** Current playhead mapped back to absolute ms inside `selectedSegment`'s source recording. */
  const playheadSourceMs = useMemo(() => {
    const pos = sourcePositionAtSceneMs(timeline, sceneMs);
    if (!pos || !selectedSegment || pos.sourceId !== selectedSegment.sourceId) return null;
    return Math.round(pos.sourceMs);
  }, [timeline, sceneMs, selectedSegment]);

  function chooseSegment(id: string) {
    setSelectedCutMs(null);
    selectSegment(id);
  }

  function scrubAtClientX(clientX: number) {
    const el = trackRef.current;
    if (!el || timeline.durationMs <= 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    onSeek(Math.round(laneToScene(layout, ratio * layout.durationMs)));
  }

  function startTrackScrub(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    // Capturing the pointer keeps the click from reaching the block under it.
    const block = (e.target as Element).closest<HTMLElement>("[data-segment-id]");
    if (block?.dataset.segmentId) chooseSegment(block.dataset.segmentId);
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubAtClientX(e.clientX);
  }

  function moveTrackScrub(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    scrubAtClientX(e.clientX);
  }

  /** Drag left/right edge trim handles directly on a timeline block to extend/trim in real time. */
  function startEdgeDrag(
    e: React.PointerEvent<HTMLButtonElement>,
    seg: TimelineSegment,
    edge: "startMs" | "endMs",
  ) {
    e.stopPropagation();
    if (e.button !== 0 || !trackRef.current || timeline.durationMs <= 0) return;
    const rect = trackRef.current.getBoundingClientRect();
    const startX = e.clientX;
    const initialMs = seg[edge];
    const msPerPx = layout.durationMs / Math.max(1, rect.width);
    let sameEdit = false;

    const onMove = (ev: PointerEvent) => {
      const deltaMs = Math.round((ev.clientX - startX) * msPerPx);
      updateSegment(seg.id, { [edge]: initialMs + deltaMs }, { sameEdit });
      sameEdit = true;
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  /** Put an ayah from the recording back where it belongs among that recording's other ayahs. */
  function addTimingFromRecording(timing: VerseTiming) {
    if (!selectedSegment) return;
    const ref = parseVerseKey(timing.verseKey);
    const created = {
      sourceId: selectedSegment.sourceId,
      verseKey: timing.verseKey,
      surah: ref.surah,
      ayah: timing.number || ref.ayah,
      startMs: timing.startMs,
      endMs: timing.endMs,
      words: timing.words,
      clipId: selectedSegment.clipId,
    };
    const sameRecording = segments.filter((s) => s.sourceId === created.sourceId && s.clipId === created.clipId);
    const before = sameRecording.findLast((s) => s.startMs < created.startMs);
    addSegment(created, before?.id ?? null);
    if (before) return;
    const { selectedSegmentId: createdId } = useStudio.getState();
    if (createdId) moveSegment(createdId, segments.indexOf(sameRecording[0]), { sameEdit: true });
  }

  function openAddModal() {
    const base = selectedSegment ?? segments.at(-1);
    const sNum = base?.surah ?? 1;
    const maxAyah = getSurah(sNum)?.versesCount ?? 7;
    setPickSurah(sNum);
    setPickAyah(base ? Math.min(maxAyah, base.ayah + 1) : 1);
    setAddOpen(true);
  }

  /** The segment playing at the playhead, when there's room to split it there. */
  const splitTarget = useMemo(() => {
    const position = sourcePositionAtSceneMs(timeline, sceneMs);
    const entry = timeline.compiledEntries[activeEntryAtSceneMs(timeline, sceneMs)];
    const segment = segments.find((s) => s.id === entry?.segmentId);
    if (!position || !segment || position.sourceId !== segment.sourceId) return null;
    const atMs = Math.round(position.sourceMs);
    const hasRoom = atMs - segment.startMs >= MIN_SPLIT_MS && segment.endMs - atMs >= MIN_SPLIT_MS;
    return hasRoom ? { segment, atMs } : null;
  }, [timeline, sceneMs, segments]);

  const pickedKey = `${pickSurah}:${pickAyah}`;
  const unusedTimings = (selectedSource?.availableTimings ?? []).filter(
    (t) => !isOnTimeline(segments, selectedSource!.id, t),
  );
  const pickedTiming = unusedTimings.find((t) => t.verseKey === pickedKey);

  function confirmAddAyah() {
    if (pickedTiming) addTimingFromRecording(pickedTiming);
    else if (splitTarget) {
      splitSegment(splitTarget.segment.id, splitTarget.atMs, { verseKey: pickedKey, surah: pickSurah, ayah: pickAyah });
    }
    setSelectedCutMs(null);
    setAddOpen(false);
  }

  const totalDur = Math.max(1, layout.durationMs);
  const lanePct = (laneMs: number) => clamp((laneMs / totalDur) * 100, 0, 100);
  const playheadPct = lanePct(sceneToLane(layout, sceneMs));
  const laneWidthPx = segments.length * LANE_PX_PER_AYAH;

  // Keep the playhead in view as it plays.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const xOf = (pct: number) => (pct / 100) * scroller.scrollWidth;
    const isVisible = (x: number) => x >= scroller.scrollLeft && x <= scroller.scrollLeft + scroller.clientWidth;
    const x = xOf(playheadPct);
    const before = xOf(lastPlayheadPctRef.current);
    lastPlayheadPctRef.current = playheadPct;
    // Someone who scrolled away from the playhead stays there until it jumps.
    const isFollowed = isVisible(before) || Math.abs(x - before) > PLAYHEAD_JUMP_PX;
    if (isFollowed && !isVisible(x)) scroller.scrollLeft = x - scroller.clientWidth * PLAYHEAD_SCROLL_SHARE;
  }, [playheadPct]);

  const videoStartPct = lanePct(sceneToLane(layout, 0));
  const videoEndPct = lanePct(sceneToLane(layout, timeline.durationMs, "end"));
  const fadeInPct = clamp((timeline.fadeIn.durationMs / totalDur) * 100, 0, 45);
  const fadeOutPct = clamp((timeline.fadeOut.durationMs / totalDur) * 100, 0, 45);
  const chosenSurahMeta = getSurah(pickSurah) ?? surahs[0];

  // Ruler ticks (5 evenly spaced marks across the timeline).
  const ticks = useMemo(() => {
    const count = 5;
    return Array.from({ length: count + 1 }, (_, i) => ({
      pct: (i / count) * 100,
      ms: Math.round(laneToScene(layout, (layout.durationMs * i) / count)),
    }));
  }, [layout]);

  return (
    <section
      dir="ltr"
      aria-label="Studio timeline"
      className="flex shrink-0 flex-col border-t border-border bg-bg-soft"
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
        <div className="flex items-center rounded-lg border border-border bg-surface p-0.5 text-[13px]">
          {(["timeline", "list"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setMode(tab)}
              className={cn(
                "rounded-md px-2.5 py-1 transition-colors",
                mode === tab ? "bg-white/12 text-fg" : "text-muted hover:text-fg",
              )}
            >
              {t(`studio.${tab}`)}
            </button>
          ))}
        </div>

        <div data-tour="studio-undo" className="flex items-center gap-1">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            title={`${t("studio.undo")} (Ctrl+Z)`}
            className="rounded-lg border border-border bg-surface px-2 py-1 text-[13px] text-muted transition-colors hover:text-fg disabled:opacity-35"
          >
            {t("studio.undo")}
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            title={`${t("studio.redo")} (Ctrl+Shift+Z)`}
            className="rounded-lg border border-border bg-surface px-2 py-1 text-[13px] text-muted transition-colors hover:text-fg disabled:opacity-35"
          >
            {t("studio.redo")}
          </button>
        </div>

        <span className="h-4 w-px bg-border" />

        <div data-tour="studio-add-controls" className="flex items-center gap-1.5">
          <Button size="sm" variant="secondary" onClick={openAddModal}>
            + {t("studio.addAyah")}
          </Button>
          <Button size="sm" variant="secondary" onClick={onOpenClipsTab}>
            + {t("studio.joinClip")}
          </Button>
          <Button size="sm" variant="secondary" onClick={onAddBackground}>
            + {t("studio.background")}
          </Button>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2 text-[13px] text-muted">
          {timeline.fadeIn.durationMs > 0 && (
            <span className="rounded-md border border-emerald/30 bg-emerald/10 px-2 py-0.5 text-[13px] tabular-nums text-emerald">
              Fade in {(timeline.fadeIn.durationMs / 1000).toFixed(1)}s
            </span>
          )}
          {timeline.fadeOut.durationMs > 0 && (
            <span className="rounded-md border border-gold/30 bg-gold/10 px-2 py-0.5 text-[13px] tabular-nums text-gold">
              Fade out {(timeline.fadeOut.durationMs / 1000).toFixed(1)}s
            </span>
          )}
          <span className="tabular-nums text-muted">
            {segments.length} {segments.length === 1 ? "ayah" : "ayahs"}
            {multiClip ? ` · ${clipBadges.size} clips` : ""}
          </span>
        </div>
      </div>

      {mode === "timeline" ? (
        <div className="space-y-3 px-4 py-3">
          {/* Interactive time ruler + visual segment track */}
          <div data-tour="studio-timeline" className="space-y-1">
            <div ref={scrollRef} className="overflow-x-auto pb-1">
              <div style={{ width: `${laneWidthPx}px` }} className="min-w-full max-w-[300%] space-y-1">
                {/* Ruler */}
                <div
                  onPointerDown={startTrackScrub}
                  onPointerMove={moveTrackScrub}
                  className="relative h-6 cursor-ew-resize select-none"
                >
                  {ticks.map((tick, i) => (
                    <span
                      key={i}
                      className={cn(
                        "absolute top-0 text-xs tabular-nums text-muted",
                        i === 0 ? "translate-x-0" : i === ticks.length - 1 ? "-translate-x-full" : "-translate-x-1/2",
                      )}
                      style={{ left: `${tick.pct}%` }}
                    >
                      {formatTimestamp(tick.ms)}
                    </span>
                  ))}
                  <span
                    className="pointer-events-none absolute top-0 z-10 rounded bg-emerald px-1.5 py-0.5 text-xs font-semibold tabular-nums text-bg"
                    style={{ left: `${playheadPct}%`, transform: `translateX(-${playheadPct}%)` }}
                  >
                    {formatTimestamp(sceneMs)}
                  </span>
                </div>

                {/* Track lane */}
                <div
                  ref={trackRef}
                  onPointerDown={startTrackScrub}
                  onPointerMove={moveTrackScrub}
                  className="relative h-16 w-full cursor-pointer select-none overflow-hidden rounded-xl border border-border bg-bg"
                >
                  {/* Parts of the recording the video leaves out */}
                  {layout.cuts.map((cut) => (
                    <button
                      key={cut.startMs}
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => {
                        selectBackground(null);
                        setSelectedCutMs(cut.startMs);
                      }}
                      aria-label={`Unused audio, ${formatTimestamp(cut.startMs)} to ${formatTimestamp(cut.endMs)}`}
                      title="Not in your video"
                      style={{
                        left: `${lanePct(cut.laneStartMs)}%`,
                        width: `${lanePct(cut.laneEndMs - cut.laneStartMs)}%`,
                      }}
                      className={cn(
                        "absolute inset-y-1 overflow-hidden rounded-lg border border-dashed bg-white/[0.04] text-xs tabular-nums transition-colors",
                        cut === selectedCut
                          ? "border-gold text-fg"
                          : "border-border text-muted hover:border-border-strong hover:text-muted",
                      )}
                    >
                      {Math.round((cut.endMs - cut.startMs) / 1000)}s
                    </button>
                  ))}

                  {/* Segment blocks */}
                  {segments.map((seg) => {
                    const span = segmentSceneSpan.get(seg.id);
                    if (!span) return null;
                    const leftPct = lanePct(sceneToLane(layout, span.startMs));
                    const widthPct = Math.max(0.5, lanePct(sceneToLane(layout, span.endMs, "end")) - leftPct);
                    const isSelected = seg.id === highlightedId;
                    const clipNum = clipBadges.get(seg.clipId ?? seg.sourceId) ?? 1;
                    const repeatBadge = repeatBadges.get(seg.id);
                    const ayahText = ayahByKey.get(seg.verseKey)?.arabic ?? "";

                    return (
                      <div
                        key={seg.id}
                        data-segment-id={seg.id}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            chooseSegment(seg.id);
                          }
                        }}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        className={cn(
                          "group absolute inset-y-1 flex flex-col justify-between overflow-hidden rounded-lg border px-2 py-1 text-left transition-colors",
                          isSelected
                            ? "z-20 border-gold bg-gold/15 shadow-[0_0_0_1px_rgba(212,175,55,0.4)]"
                            : clipNum % 2 === 1
                              ? "z-10 border-emerald/35 bg-emerald/10 hover:border-emerald/60"
                              : "z-10 border-sky-400/35 bg-sky-400/10 hover:border-sky-400/60",
                        )}
                      >
                        <div className="flex items-center gap-1 overflow-hidden">
                          <span className="shrink-0 text-[13px] font-medium tabular-nums text-fg">
                            {seg.verseKey}
                          </span>
                          {repeatBadge && (
                            <span className="shrink-0 rounded bg-gold/20 px-1 text-xs text-gold">
                              {repeatBadge}
                            </span>
                          )}
                          {multiClip && (
                            <span className="ml-auto shrink-0 text-xs text-muted">C{clipNum}</span>
                          )}
                        </div>
                        <div dir="rtl" className="arabic truncate text-base text-muted">
                          {ayahText}
                        </div>

                        {/* Draggable left/right trim handles on the selected block */}
                        {isSelected && (
                          <>
                            <button
                              type="button"
                              aria-label={`Trim start of ${seg.verseKey}`}
                              onPointerDown={(e) => startEdgeDrag(e, seg, "startMs")}
                              className="absolute inset-y-0 left-0 w-2 cursor-ew-resize bg-gold/60 hover:bg-gold"
                            />
                            <button
                              type="button"
                              aria-label={`Trim end of ${seg.verseKey}`}
                              onPointerDown={(e) => startEdgeDrag(e, seg, "endMs")}
                              className="absolute inset-y-0 right-0 w-2 cursor-ew-resize bg-gold/60 hover:bg-gold"
                            />
                          </>
                        )}
                      </div>
                    );
                  })}

                  {/* Fade-in visual ramp overlay */}
                  {fadeInPct > 0 && (
                    <div
                      className="pointer-events-none absolute inset-y-0 z-25"
                      style={{ left: `${videoStartPct}%`, width: `${fadeInPct}%` }}
                    >
                      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full">
                        <polygon points="0,0 100,0 0,100" fill="rgba(0,0,0,0.55)" />
                        <line x1="0" y1="100" x2="100" y2="0" stroke="#34d399" strokeWidth="3" />
                      </svg>
                    </div>
                  )}

                  {/* Fade-out visual ramp overlay */}
                  {fadeOutPct > 0 && (
                    <div
                      className="pointer-events-none absolute inset-y-0 z-25"
                      style={{ right: `${100 - videoEndPct}%`, width: `${fadeOutPct}%` }}
                    >
                      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full">
                        <polygon points="0,0 100,0 100,100" fill="rgba(0,0,0,0.55)" />
                        <line x1="0" y1="0" x2="100" y2="100" stroke="#e5c158" strokeWidth="3" />
                      </svg>
                    </div>
                  )}

                  {/* Playhead needle */}
                  <div
                    className="pointer-events-none absolute inset-y-0 z-30 w-0.5 bg-emerald shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                    style={{ left: `${playheadPct}%` }}
                  >
                    <span className="absolute -left-1.5 -top-0.5 h-2.5 w-3.5 rounded-b-sm bg-emerald" />
                  </div>
                </div>

                <BackgroundLane
                  placed={backgroundRuns}
                  snapToMs={ayahStartsMs}
                  pctOf={(ms, edge) => lanePct(sceneToLane(layout, ms, edge))}
                  sceneMsAt={(share) => laneToScene(layout, clamp(share, 0, 1) * layout.durationMs)}
                  playheadPct={playheadPct}
                  onAdd={onAddBackground}
                />
              </div>
            </div>
          </div>

          {/* Selected cut: bring it back */}
          {selectedCut && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-[13px] text-muted">
              <span className="mr-auto tabular-nums">
                {formatTimestamp(selectedCut.startMs)} to {formatTimestamp(selectedCut.endMs)} of the recording is
                not in your video.
              </span>
              {([
                [selectedCut.beforeId, { endMs: selectedCut.endMs }],
                [selectedCut.afterId, { startMs: selectedCut.startMs }],
              ] as const).map(([id, patch]) => {
                const seg = segments.find((s) => s.id === id);
                if (!seg) return null;
                return (
                  <Button
                    key={seg.id}
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      updateSegment(seg.id, patch);
                      chooseSegment(seg.id);
                    }}
                  >
                    Add to {seg.verseKey}
                  </Button>
                );
              })}
              <Button size="sm" variant="ghost" onClick={() => setSelectedCutMs(null)}>
                Close
              </Button>
            </div>
          )}

          {/* Selected segment editing bar */}
          {selectedBackground && !selectedCut && <BackgroundBar clip={selectedBackground} />}
          {selectedSegment && !selectedCut && !selectedBackground && (
            <div
              data-tour="studio-segment-bar"
              className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-surface px-3 py-2.5"
            >
              <div className="min-w-0 max-w-xs">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-medium text-gold">{selectedSegment.verseKey}</span>
                  <span className="text-[13px] text-muted">
                    {getSurah(selectedSegment.surah)?.nameSimple}
                  </span>
                  {selectedSource?.durationMs && (
                    <span className="text-xs tabular-nums text-muted">
                      (full audio: {formatTimestamp(selectedSource.durationMs)})
                    </span>
                  )}
                </div>
                <p dir="rtl" className="arabic truncate text-lg text-fg">
                  {ayahByKey.get(selectedSegment.verseKey)?.arabic ?? ""}
                </p>
              </div>

              {/* Start editor */}
              <div data-tour="studio-start" className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-2 py-1">
                <span className="text-xs uppercase tracking-wider text-muted">Starts</span>
                <button
                  type="button"
                  onClick={() =>
                    updateSegment(selectedSegment.id, { startMs: selectedSegment.startMs - NUDGE_MS })
                  }
                  disabled={selectedSegment.startMs <= 0}
                  title="Move start 0.2s earlier"
                  aria-label="Move start earlier"
                  className="h-8 w-8 rounded-lg border border-border disabled:opacity-40 text-[13px] text-muted hover:text-fg"
                >
                  −
                </button>
                <TimestampInput
                  label="Selected ayah start"
                  valueMs={selectedSegment.startMs}
                  onChange={(startMs) => updateSegment(selectedSegment.id, { startMs })}
                />
                <button
                  type="button"
                  onClick={() =>
                    updateSegment(selectedSegment.id, { startMs: selectedSegment.startMs + NUDGE_MS })
                  }
                  title="Move start 0.2s later"
                  aria-label="Move start later"
                  className="h-8 w-8 rounded-lg border border-border disabled:opacity-40 text-[13px] text-muted hover:text-fg"
                >
                  +
                </button>
                {playheadSourceMs !== null && (
                  <button
                    type="button"
                    onClick={() => updateSegment(selectedSegment.id, { startMs: playheadSourceMs })}
                    className="rounded px-1.5 py-0.5 text-xs text-emerald hover:bg-emerald/10"
                    title="Set start to current playback position"
                  >
                    Use playhead
                  </button>
                )}
              </div>

              {/* End editor */}
              <div data-tour="studio-end" className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-2 py-1">
                <span className="text-xs uppercase tracking-wider text-muted">Ends</span>
                <button
                  type="button"
                  onClick={() =>
                    updateSegment(selectedSegment.id, { endMs: selectedSegment.endMs - NUDGE_MS })
                  }
                  title="Move end 0.2s earlier"
                  aria-label="Move end earlier"
                  className="h-8 w-8 rounded-lg border border-border disabled:opacity-40 text-[13px] text-muted hover:text-fg"
                >
                  −
                </button>
                <TimestampInput
                  label="Selected ayah end"
                  valueMs={selectedSegment.endMs}
                  onChange={(endMs) => updateSegment(selectedSegment.id, { endMs })}
                />
                <button
                  type="button"
                  onClick={() =>
                    updateSegment(selectedSegment.id, { endMs: selectedSegment.endMs + NUDGE_MS })
                  }
                  disabled={selectedSegment.endMs >= (selectedSource?.durationMs || Infinity)}
                  title="Move end 0.2s later"
                  aria-label="Move end later"
                  className="h-8 w-8 rounded-lg border border-border disabled:opacity-40 text-[13px] text-muted hover:text-fg"
                >
                  +
                </button>
                {playheadSourceMs !== null && (
                  <button
                    type="button"
                    onClick={() => updateSegment(selectedSegment.id, { endMs: playheadSourceMs })}
                    className="rounded px-1.5 py-0.5 text-xs text-emerald hover:bg-emerald/10"
                    title="Set end to current playback position"
                  >
                    Use playhead
                  </button>
                )}
              </div>

              {/* Quick actions */}
              <div className="ml-auto flex flex-wrap items-center gap-1">
                {adjacentFromRecording.prev && (
                  <button
                    type="button"
                    onClick={() => addTimingFromRecording(adjacentFromRecording.prev!)}
                    className="rounded-lg border border-emerald/40 bg-emerald/10 px-2 py-1 text-[13px] text-emerald hover:bg-emerald/20"
                    title="Add previous ayah from the original recording"
                  >
                    + {adjacentFromRecording.prev.verseKey}
                  </button>
                )}
                {adjacentFromRecording.next && (
                  <button
                    type="button"
                    onClick={() => addTimingFromRecording(adjacentFromRecording.next!)}
                    className="rounded-lg border border-emerald/40 bg-emerald/10 px-2 py-1 text-[13px] text-emerald hover:bg-emerald/20"
                    title="Add next ayah from the original recording"
                  >
                    + {adjacentFromRecording.next.verseKey}
                  </button>
                )}
                <div data-tour="studio-move" className="flex items-center gap-1">
                  <span className="mr-1 text-[13px] text-muted">Move</span>
                  {([
                    ["Start", 0],
                    ["← Earlier", selectedIndex - 1],
                    ["Later →", selectedIndex + 1],
                    ["End", segments.length - 1],
                  ] as const).map(([label, toIndex]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => moveSegment(selectedSegment.id, toIndex)}
                      disabled={toIndex < 0 || toIndex >= segments.length || toIndex === selectedIndex}
                      className="rounded-lg border border-border-strong bg-surface-2 px-2 py-1 text-[13px] text-fg transition-colors hover:bg-white/10 disabled:border-border disabled:text-muted disabled:hover:bg-surface-2"
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => duplicateSegment(selectedSegment.id)}
                  title="Repeat this ayah on the timeline"
                  className="rounded-lg border border-border bg-surface-2 px-2 py-1 text-[13px] text-muted hover:text-fg"
                >
                  Repeat
                </button>
                <button
                  type="button"
                  onClick={() => removeSegment(selectedSegment.id)}
                  disabled={segments.length <= 1}
                  className="rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1 text-[13px] text-red-300 hover:bg-red-500/20 disabled:opacity-35"
                >
                  Remove
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Detailed row-by-row list view */
        <div className="max-h-56 overflow-y-auto px-4 py-3">
          <ul className="space-y-2">
            {segments.map((seg, idx) => {
              const span = segmentSceneSpan.get(seg.id);
              const isSelected = seg.id === selectedSegment?.id;
              const repeatBadge = repeatBadges.get(seg.id);
              return (
                <li
                  key={seg.id}
                  onClick={() => selectSegment(seg.id)}
                  className={cn(
                    "flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2 text-[13px] transition-colors",
                    isSelected
                      ? "border-gold/60 bg-gold/[0.06]"
                      : "border-border bg-surface hover:border-border-strong",
                  )}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      selectSegment(seg.id);
                      if (span) onSeek(span.startMs);
                    }}
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-border bg-surface-2 text-muted hover:text-emerald"
                    aria-label={`Jump to ${seg.verseKey}`}
                  >
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </button>
                  <span className="w-12 shrink-0 font-medium tabular-nums text-gold">
                    {seg.verseKey}
                    {repeatBadge ? ` ${repeatBadge}` : ""}
                  </span>
                  <span dir="rtl" className="arabic min-w-0 flex-1 truncate text-right text-sm text-fg">
                    {ayahByKey.get(seg.verseKey)?.arabic ?? ""}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <TimestampInput
                      label={`Ayah ${seg.verseKey} start`}
                      valueMs={seg.startMs}
                      onChange={(startMs) => updateSegment(seg.id, { startMs })}
                    />
                    <span className="text-muted">to</span>
                    <TimestampInput
                      label={`Ayah ${seg.verseKey} end`}
                      valueMs={seg.endMs}
                      onChange={(endMs) => updateSegment(seg.id, { endMs })}
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveSegment(seg.id, idx - 1);
                      }}
                      className="rounded border border-border px-1.5 py-0.5 text-muted hover:text-fg disabled:opacity-30"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === segments.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveSegment(seg.id, idx + 1);
                      }}
                      className="rounded border border-border px-1.5 py-0.5 text-muted hover:text-fg disabled:opacity-30"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        duplicateSegment(seg.id);
                      }}
                      className="rounded border border-border px-1.5 py-0.5 text-muted hover:text-fg"
                    >
                      Dup
                    </button>
                    <button
                      type="button"
                      disabled={segments.length <= 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        removeSegment(seg.id);
                      }}
                      className="rounded border border-red-500/30 px-1.5 py-0.5 text-red-300 hover:bg-red-500/10 disabled:opacity-30"
                    >
                      ×
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Add ayah modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add ayah to timeline">
        <div className="space-y-4 p-5">
          {unusedTimings.length > 0 && (
            <div className="space-y-2">
              <Eyebrow>In the recording, not in your video</Eyebrow>
              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-border bg-surface p-2.5">
                {unusedTimings.map((t, i) => (
                  <button
                    key={`${t.verseKey}-${t.startMs}-${i}`}
                    type="button"
                    onClick={() => {
                      addTimingFromRecording(t);
                      setAddOpen(false);
                    }}
                    className="rounded-lg border border-border bg-surface-2 px-2.5 py-1 text-[13px] tabular-nums text-fg transition-colors hover:border-emerald/60 hover:text-emerald"
                  >
                    {t.verseKey} ({formatTimestamp(t.startMs)})
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className={cn("space-y-3", unusedTimings.length > 0 && "border-t border-border pt-4")}>
            <Eyebrow>{unusedTimings.length > 0 ? "Or choose an ayah" : "Choose an ayah"}</Eyebrow>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-1">
                <span className="text-[13px] text-muted">Surah</span>
                <select
                  value={pickSurah}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    setPickSurah(num);
                    setPickAyah(1);
                  }}
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-fg outline-none"
                >
                  {surahs.map((s) => (
                    <option key={s.number} value={s.number} className="bg-bg-soft">
                      {s.number}. {s.nameSimple}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <span className="text-[13px] text-muted">Ayah</span>
                <input
                  type="number"
                  min={1}
                  max={chosenSurahMeta.versesCount}
                  value={pickAyah}
                  onChange={(e) =>
                    setPickAyah(clamp(Number(e.target.value) || 1, 1, chosenSurahMeta.versesCount))
                  }
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-fg outline-none"
                />
              </div>
            </div>
            <p className="text-[13px] leading-relaxed text-muted">
              {pickedTiming
                ? `${pickedKey} will be added from the recording, at ${formatTimestamp(pickedTiming.startMs)}.`
                : splitTarget
                  ? `Use this for an ayah the timeline missed. ${pickedKey} will start at the playhead (${formatTimestamp(sceneMs)}) and take over the rest of ${splitTarget.segment.verseKey}.`
                  : "Close this and pause the preview where the missing ayah begins, then add it there."}{" "}
              If it isn&apos;t in this recording, use Join clip to add it from a reciter.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button variant="gold" onClick={confirmAddAyah} disabled={!pickedTiming && !splitTarget}>
                Add ayah
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </section>
  );
}
