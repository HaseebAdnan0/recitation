"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AspectRatio,
  BackgroundAsset,
  BackgroundSearchResult,
} from "@/lib/types";
import { cn, formatEstimate } from "@/lib/utils";
import {
  orientationForAspect,
  searchBackgrounds,
  type BackgroundProvider,
  type BackgroundType,
} from "@/lib/backgrounds";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/controls";
import { Spinner } from "@/components/ui/Modal";

type MainTab = "videos" | "photos" | "import";

const MAIN_TABS: Array<{ value: MainTab; label: string }> = [
  { value: "videos", label: "Videos" },
  { value: "photos", label: "Photos" },
  { value: "import", label: "Import" },
];

const PROVIDERS: Array<{ value: BackgroundProvider; label: string; envKey: string }> = [
  { value: "pexels", label: "Pexels", envKey: "PEXELS_API_KEY" },
  { value: "pixabay", label: "Pixabay", envKey: "PIXABAY_API_KEY" },
];

export function BackgroundPanel({
  aspectRatio,
  value,
  onChange,
}: {
  aspectRatio: AspectRatio;
  value: BackgroundAsset | null;
  onChange: (bg: BackgroundAsset | null) => void;
}) {
  const [tab, setTab] = useState<MainTab>("videos");
  const [provider, setProvider] = useState<BackgroundProvider>("pexels");
  const [query, setQuery] = useState("nature");
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<BackgroundSearchResult[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searched, setSearched] = useState(false);

  // Token to guard against out-of-order responses when filters change rapidly.
  const reqRef = useRef(0);

  const mediaType: BackgroundType = tab === "photos" ? "photo" : "video";

  const runSearch = useCallback(
    async (nextPage: number, append: boolean, q: string) => {
      if (tab === "import") return;
      const token = ++reqRef.current;
      if (append) setLoadingMore(true);
      else setLoading(true);

      const res = await searchBackgrounds(provider, mediaType, {
        q,
        page: nextPage,
        orientation: orientationForAspect(aspectRatio),
      });

      if (token !== reqRef.current) return; // stale

      setDisabled(Boolean(res.disabled));
      setHasMore(res.hasMore);
      setPage(res.page);
      setResults((prev) => (append ? [...prev, ...res.results] : res.results));
      setSearched(true);
      setLoading(false);
      setLoadingMore(false);
    },
    [aspectRatio, mediaType, provider, tab],
  );

  // Re-run search when the media tab, provider, or aspect orientation changes.
  useEffect(() => {
    if (tab === "import") return;
    setResults([]);
    setSearched(false);
    runSearch(1, false, query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, provider, aspectRatio]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(1, false, query);
  };

  const onImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    const isVideo = file.type.startsWith("video/");
    const bg: BackgroundAsset = {
      id: `upload-${file.name}`,
      source: "upload",
      type: isVideo ? "video" : "photo",
      previewImage: objectUrl,
      url: objectUrl,
      width: 0,
      height: 0,
    };
    onChange(bg);
  };

  const isSelected = (r: BackgroundSearchResult) =>
    value?.source === r.source && value?.id === r.id;

  return (
    <div className="space-y-4">
      <Tabs options={MAIN_TABS} value={tab} onChange={setTab} />

      {tab === "import" ? (
        <ImportTab value={value} onImportFile={onImportFile} onClear={() => onChange(null)} />
      ) : (
        <div className="space-y-4">
          {/* Provider toggle */}
          <div className="flex items-center gap-2">
            {PROVIDERS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setProvider(p.value)}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                  provider === p.value
                    ? "border-emerald/60 bg-emerald/10 text-emerald"
                    : "border-border bg-surface text-muted hover:text-fg hover:border-border-strong",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Search box */}
          <form onSubmit={onSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search backgrounds…"
                className={cn(
                  "h-10 w-full rounded-xl border border-border bg-surface pl-3 pr-10 text-sm text-fg",
                  "placeholder:text-faint outline-none transition-colors",
                  "focus:border-border-strong",
                )}
              />
              <button
                type="submit"
                aria-label="Search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-fg"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
              </button>
            </div>
          </form>

          {/* Disabled provider note */}
          {disabled ? (
            <div className="rounded-xl border border-border bg-surface px-3 py-3 text-xs text-faint">
              Add {provider === "pexels" ? "PEXELS_API_KEY" : "PIXABAY_API_KEY"} to enable {provider === "pexels" ? "Pexels" : "Pixabay"} results.
            </div>
          ) : loading ? (
            <div className="flex items-center justify-center py-10 text-muted">
              <Spinner />
            </div>
          ) : searched && results.length === 0 ? (
            <div className="rounded-xl border border-border bg-surface px-3 py-6 text-center text-xs text-faint">
              No results. Try another search.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2">
                {results.map((r) => {
                  const selected = isSelected(r);
                  return (
                    <button
                      key={`${r.source}-${r.id}`}
                      type="button"
                      onClick={() => onChange(r)}
                      title={r.author ? `by ${r.author}` : undefined}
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
                        <span className="absolute bottom-1 right-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
                          {formatEstimate(r.durationSec * 1000)}
                        </span>
                      )}
                      {selected && (
                        <span className="absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald text-black">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M20 6 9 17l-5-5" />
                          </svg>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {hasMore && (
                <div className="flex justify-center pt-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={loadingMore}
                    onClick={() => runSearch(page + 1, true, query)}
                  >
                    {loadingMore ? <Spinner className="h-4 w-4" /> : "Load more"}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <BackgroundCredit value={value} />
    </div>
  );
}

/**
 * Pexels/Pixabay attribution required by their terms of service. Shown
 * whenever a stock background is selected, with links back to the author
 * and the provider. Any link whose URL is missing is rendered as plain text.
 */
function BackgroundCredit({ value }: { value: BackgroundAsset | null }) {
  if (!value || (value.source !== "pexels" && value.source !== "pixabay")) {
    return null;
  }

  const sourceUrl = value.sourceUrl;
  const providerLabel = value.source === "pexels" ? "Pexels" : "Pixabay";
  const noun = value.type === "video" ? "Video" : "Photo";
  const author = value.author;

  const authorNode = author ? (
    value.authorUrl ? (
      <a
        href={value.authorUrl}
        target="_blank"
        rel="noreferrer"
        className="text-muted underline-offset-2 hover:text-fg hover:underline"
      >
        {author}
      </a>
    ) : (
      <span className="text-muted">{author}</span>
    )
  ) : null;

  const providerNode = sourceUrl ? (
    <a
      href={sourceUrl}
      target="_blank"
      rel="noreferrer"
      className="text-muted underline-offset-2 hover:text-fg hover:underline"
    >
      {providerLabel}
    </a>
  ) : (
    <span className="text-muted">{providerLabel}</span>
  );

  return (
    <p className="text-[11px] text-faint">
      {authorNode ? <>{noun} by {authorNode} on {providerNode}</> : <>{noun} on {providerNode}</>}
    </p>
  );
}

function ImportTab({
  value,
  onImportFile,
  onClear,
}: {
  value: BackgroundAsset | null;
  onImportFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClear: () => void;
}) {
  const isUpload = value?.source === "upload";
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
        <span className="text-sm text-fg">Upload an image or video</span>
        <span className="text-xs text-faint">PNG, JPG, MP4 — used as your background</span>
        <input
          type="file"
          accept="image/*,video/*"
          onChange={onImportFile}
          className="hidden"
        />
      </label>

      {isUpload && value && (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface p-2">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-surface-2">
            {value.type === "video" ? (
              <video src={value.url} muted className="h-full w-full object-cover" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={value.previewImage} alt="Uploaded background" className="h-full w-full object-cover" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs text-fg">{value.id.replace(/^upload-/, "")}</div>
            <div className="text-[10px] uppercase tracking-wider text-faint">{value.type}</div>
          </div>
          <Button variant="ghost" size="sm" onClick={onClear}>
            Remove
          </Button>
        </div>
      )}
    </div>
  );
}
