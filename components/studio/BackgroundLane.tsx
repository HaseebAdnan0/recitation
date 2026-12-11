"use client";

import { useEffect, useRef, useState } from "react";
import { BackgroundThumb } from "@/components/studio/BackgroundThumb";
import { draggedBackground, isBackgroundDrag } from "@/lib/background-drag";
import { importBackground } from "@/lib/backgrounds-import";
import { dropIndex, MIN_CLIP_MS, type PlacedBackground } from "@/lib/render/backgrounds";
import { useStudio } from "@/lib/store";
import { cn } from "@/lib/utils";

/** Moving less than this is a click. */
const DRAG_PX = 5;
/** An edge this close to the start of an ayah lands on it. */
const SNAP_PX = 8;

/** The timeline's row of backgrounds. Drag to reorder, drag an edge to change how long one plays. */
export function BackgroundLane({
  placed,
  snapToMs,
  pctOf,
  sceneMsAt,
  playheadPct,
  onAdd,
}: {
  placed: PlacedBackground[];
  /** Moments in the video that edges land on. */
  snapToMs: number[];
  /** Where a moment is drawn, as a percentage of the lane. `edge` says which side of a cut. */
  pctOf: (sceneMs: number, edge?: "start" | "end") => number;
  /** The moment at a share of the lane's width, 0 to 1. */
  sceneMsAt: (share: number) => number;
  playheadPct: number;
  onAdd: () => void;
}) {
  const selectedId = useStudio((s) => s.selectedBackgroundId);
  const selectBackground = useStudio((s) => s.selectBackground);
  const addBackground = useStudio((s) => s.addBackground);
  const moveBackground = useStudio((s) => s.moveBackground);
  const trimBackground = useStudio((s) => s.trimBackground);

  const laneRef = useRef<HTMLDivElement>(null);
  const placedRef = useRef(placed);
  useEffect(() => {
    placedRef.current = placed;
  }, [placed]);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [isDropTarget, setDropTarget] = useState(false);

  function msAtClientX(clientX: number): number {
    const rect = laneRef.current?.getBoundingClientRect();
    return rect ? sceneMsAt((clientX - rect.left) / Math.max(1, rect.width)) : 0;
  }

  function trackPointer(onMove: (event: PointerEvent) => void, onEnd: () => void) {
    const end = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      onEnd();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  function startMove(event: React.PointerEvent, { clipId, isRepeat }: PlacedBackground) {
    if (event.button !== 0) return;
    selectBackground(clipId);
    if (isRepeat || event.pointerType === "touch") return;
    const startX = event.clientX;
    let isDragging = false;
    let hasMoved = false;
    trackPointer(
      (move) => {
        if (!isDragging && Math.abs(move.clientX - startX) < DRAG_PX) return;
        isDragging = true;
        setDraggedId(clipId);
        const toIndex = dropIndex(placedRef.current, msAtClientX(move.clientX), clipId);
        const order = useStudio.getState().config.backgrounds;
        if (order[toIndex]?.id === clipId) return;
        moveBackground(clipId, toIndex, { sameEdit: hasMoved });
        hasMoved = true;
      },
      () => setDraggedId(null),
    );
  }

  function startTrim(event: React.PointerEvent, { clipId, startMs }: PlacedBackground) {
    event.stopPropagation();
    if (event.button !== 0) return;
    selectBackground(clipId);
    let sameEdit = false;
    trackPointer(
      (move) => {
        const endMs = msAtClientX(move.clientX);
        const reachMs = msAtClientX(move.clientX + SNAP_PX) - endMs;
        const snapped = snapToMs.find((ms) => Math.abs(ms - endMs) <= reachMs) ?? endMs;
        trimBackground(clipId, Math.round(Math.max(MIN_CLIP_MS, snapped - startMs)), { sameEdit });
        sameEdit = true;
      },
      () => {},
    );
  }

  async function drop(event: React.DragEvent) {
    event.preventDefault();
    setDropTarget(false);
    const index = dropIndex(placed, msAtClientX(event.clientX));
    const background = draggedBackground(event.dataTransfer);
    if (background) {
      addBackground(background, index);
      return;
    }
    const imported = await Promise.all([...event.dataTransfer.files].map(importBackground));
    imported.forEach((asset, i) => asset && addBackground(asset, index + i));
  }

  return (
    <div
      ref={laneRef}
      data-tour="studio-backgrounds"
      onDragOver={(event) => {
        if (!isBackgroundDrag(event.dataTransfer)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        setDropTarget(true);
      }}
      onDragLeave={() => setDropTarget(false)}
      onDrop={(event) => void drop(event)}
      className={cn(
        "relative h-12 w-full select-none overflow-hidden rounded-xl border bg-bg",
        isDropTarget ? "border-emerald" : "border-border",
      )}
    >
      {placed.length === 0 && (
        <button
          type="button"
          onClick={onAdd}
          className="sticky left-0 flex h-full w-full max-w-[90vw] items-center gap-1.5 px-3 text-[13px] text-muted transition-colors hover:text-fg"
        >
          + Background
        </button>
      )}
      {placed.map((block) => {
        const { clipId, background, startMs, endMs, isRepeat } = block;
        const left = pctOf(startMs);
        const isSelected = clipId === selectedId;
        return (
          <div
            key={`${clipId}-${startMs}`}
            role="button"
            tabIndex={0}
            aria-label={isRepeat ? "Repeated background" : "Background"}
            onPointerDown={(event) => startMove(event, block)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              selectBackground(clipId);
            }}
            style={{ left: `${left}%`, width: `${Math.max(0.2, pctOf(endMs, "end") - left)}%` }}
            className={cn(
              "absolute inset-y-1 overflow-hidden rounded-lg border-2 bg-surface-2",
              isRepeat ? "cursor-pointer opacity-40" : "cursor-grab active:cursor-grabbing",
              isSelected ? "z-10 border-gold" : "border-bg hover:border-border-strong",
              clipId === draggedId && "opacity-70",
            )}
          >
            <Filmstrip background={background} />
            {isSelected && !isRepeat && (
              <span
                onPointerDown={(event) => startTrim(event, block)}
                aria-hidden
                className="absolute inset-y-0 right-0 w-2.5 touch-none cursor-ew-resize bg-gold"
              />
            )}
          </div>
        );
      })}
      <div
        className="pointer-events-none absolute inset-y-0 z-30 w-0.5 bg-emerald"
        style={{ left: `${playheadPct}%` }}
      />
    </div>
  );
}

function Filmstrip({ background }: { background: PlacedBackground["background"] }) {
  if (background.type === "video" && background.previewImage === background.url) {
    return <BackgroundThumb background={background} className="h-full w-20" />;
  }
  return (
    <div
      className="pointer-events-none h-full w-full bg-repeat-x"
      style={{ backgroundImage: `url(${JSON.stringify(background.previewImage)})`, backgroundSize: "auto 100%" }}
    />
  );
}
