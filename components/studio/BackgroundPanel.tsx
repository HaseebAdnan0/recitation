"use client";

import { useEffect, useMemo, useState } from "react";
import type { AspectRatio, BackgroundAsset, BackgroundClip } from "@/lib/types";
import { cn, formatEstimate } from "@/lib/utils";
import {
  BACKGROUND_CATEGORIES,
  chooseBackgrounds,
  loadBackgroundLibrary,
  mixCategories,
  type BackgroundCategory,
  type LibraryBackground,
} from "@/lib/background-library";
import { startBackgroundDrag } from "@/lib/background-drag";
import { importBackground } from "@/lib/backgrounds-import";
import { isSameBackground } from "@/lib/render/backgrounds";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { Tabs } from "@/components/ui/controls";
import { Spinner } from "@/components/ui/Modal";

type MainTab = "videos" | "photos" | "import";

const MAIN_TABS: Array<{ value: MainTab; label: string }> = [
  { value: "videos", label: "Videos" },
  { value: "photos", label: "Photos" },
  { value: "import", label: "Import" },
];

const PAGE_SIZE = 18;
const ALL = "all";
const CATEGORY_OPTIONS = [
  { value: ALL, label: "All backgrounds" },
  ...Object.entries(BACKGROUND_CATEGORIES).map(([value, label]) => ({ value, label })),
];

export function BackgroundPanel({
  aspectRatio,
  clips,
  onAdd,
  onRemove,
}: {
  aspectRatio: AspectRatio;
  /** The backgrounds already in the video. */
  clips: BackgroundClip[];
  onAdd: (background: BackgroundAsset) => void;
  onRemove: (background: BackgroundAsset) => void;
}) {
  const [tab, setTab] = useState<MainTab>("videos");
  const [category, setCategory] = useState(ALL);
  const [shownCount, setShownCount] = useState(PAGE_SIZE);
  const [library, setLibrary] = useState<LibraryBackground[] | null>(null);

  useEffect(() => {
    let current = true;
    void loadBackgroundLibrary().then((loaded) => {
      if (current) setLibrary(loaded);
    });
    return () => {
      current = false;
    };
  }, []);

  const results = useMemo(() => {
    const found = chooseBackgrounds(library ?? [], {
      type: tab === "photos" ? "photo" : "video",
      category: category === ALL ? null : (category as BackgroundCategory),
      aspectRatio,
    });
    return category === ALL ? mixCategories(found) : found;
  }, [library, tab, category, aspectRatio]);

  const onImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    const imported = await Promise.all(files.map(importBackground));
    imported.forEach((asset) => asset && onAdd(asset));
  };

  const placeOf = (asset: BackgroundAsset) =>
    clips.findIndex(({ background }) => isSameBackground(background, asset)) + 1;

  return (
    <div className="space-y-4">
      <Tabs
        options={MAIN_TABS}
        value={tab}
        onChange={(next) => {
          setTab(next);
          setShownCount(PAGE_SIZE);
        }}
      />

      {tab === "import" ? (
        <ImportTab onImportFiles={onImportFiles} />
      ) : (
        <div className="space-y-4">
          <Dropdown
            label="Kind of background"
            options={CATEGORY_OPTIONS}
            value={category}
            onChange={(next) => {
              setCategory(next);
              setShownCount(PAGE_SIZE);
            }}
          />

          {!library ? (
            <div className="flex items-center justify-center py-10 text-muted">
              <Spinner />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2">
                {results.slice(0, shownCount).map((r) => {
                  const place = placeOf(r);
                  const selected = place > 0;
                  return (
                    <button
                      key={`${r.source}-${r.id}`}
                      type="button"
                      onClick={() => (selected ? onRemove(r) : onAdd(r))}
                      draggable
                      onDragStart={(e) => startBackgroundDrag(e.dataTransfer, r)}
                      aria-pressed={selected}
                      title={r.author ? `By ${r.author} on Pexels` : undefined}
                      className={cn(
                        "group relative aspect-square overflow-hidden rounded-xl border bg-surface-2 transition-all",
                        selected
                          ? "border-transparent ring-2 ring-emerald"
                          : "border-border hover:border-border-strong",
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={r.previewImage}
                        alt={r.author ? `Background by ${r.author}` : "Background"}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      />
                      {r.type === "video" && r.durationSec !== undefined && (
                        <span className="absolute bottom-1 end-1 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-medium text-white">
                          {formatEstimate(r.durationSec * 1000)}
                        </span>
                      )}
                      {!selected && (
                        <span className="absolute start-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/70 text-sm leading-none text-white">
                          +
                        </span>
                      )}
                      {selected && (
                        <span className="absolute start-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald text-black">
                          <span className="text-xs font-semibold tabular-nums">{place}</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {results.length > shownCount && (
                <div className="flex justify-center pt-1">
                  <Button variant="secondary" size="sm" onClick={() => setShownCount((count) => count + PAGE_SIZE)}>
                    Load more
                  </Button>
                </div>
              )}
              <p className="text-xs text-faint">
                From{" "}
                <a href="https://www.pexels.com" target="_blank" rel="noreferrer" className="hover:text-fg hover:underline">
                  Pexels
                </a>
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ImportTab({ onImportFiles }: { onImportFiles: (e: React.ChangeEvent<HTMLInputElement>) => void }) {
  return (
    <div className="space-y-3">
      <label
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-surface px-4 py-8 text-center transition-colors",
          "hover:border-border-strong",
        )}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-muted">
          <path d="M12 16V4m0 0L7 9m5-5 5 5" />
          <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
        </svg>
        <span className="text-sm text-fg">Upload images or videos</span>
        <span className="text-xs text-faint">PNG, JPG or MP4 file for the background</span>
        <input
          type="file"
          accept="image/*,video/*"
          multiple
          onChange={onImportFiles}
          className="hidden"
        />
      </label>
    </div>
  );
}
