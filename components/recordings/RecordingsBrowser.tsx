"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/auth/SessionProvider";
import { SignInDialog } from "@/components/auth/SignInDialog";
import { SurahPicker } from "@/components/library/SurahPicker";
import { RecordingCard } from "@/components/recordings/RecordingCard";
import { RecordingFilterSidebar } from "@/components/recordings/RecordingFilterSidebar";
import { Button } from "@/components/ui/Button";
import { ShareLink } from "@/components/ui/ShareLink";
import { useUrlParams } from "@/hooks/useUrlParams";
import { MessageText } from "@/components/ui/MessageText";
import { Spinner } from "@/components/ui/Modal";
import { recordingHeading, recordingOccasion } from "@/lib/recordings/labels";
import { LIKE_ERROR, NO_LIKES, sendLike, toggledLike } from "@/lib/recordings/send-like";
import { prepareForStudio } from "@/lib/recordings/open-in-studio";
import {
  RECORDING_FILTERS,
  RECORDING_RECITERS,
  type Recording,
  type RecordingFilter,
  type RecordingFilters,
  type RecordingLike,
  type RecordingListResponse,
  type RecordingSort,
} from "@/lib/recordings/types";
import { useStudio } from "@/lib/store";
import { cn } from "@/lib/utils";

const SORTS: Array<{ value: RecordingSort; label: string }> = [
  { value: "newest", label: "Newest" },
  { value: "popular", label: "Most liked" },
];
const SEARCH_DELAY_MS = 300;
const LOAD_ERROR = "The recordings failed to load. Check your connection and try again.";

/** The search on screen. The home page has more above the library, so its links go to it. */
function shareSearchPath(): string {
  const { pathname, search } = window.location;
  return `${pathname}${search}${pathname === "/" ? "#library" : ""}`;
}

interface Loaded extends RecordingListResponse {
  /** The query these results answer. */
  key: string;
  page: number;
}

async function fetchRecordings(key: string, page: number, signal?: AbortSignal): Promise<Loaded> {
  const res = await fetch(`/api/recordings?${key}&page=${page}`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return { ...((await res.json()) as RecordingListResponse), key, page };
}

/** The library of surahs and recordings, or one reciter's recordings. */
export function RecordingsBrowser({ reciter }: { reciter?: string }) {
  const router = useRouter();
  const setTimelineProject = useStudio((s) => s.setTimelineProject);

  const { user, signInAvailable } = useSession();
  const [signInOpen, setSignInOpen] = useState(false);
  const [params, setParams] = useUrlParams();
  const sort: RecordingSort = params.get("sort") === "popular" ? "popular" : "newest";
  const search = params.get("search") ?? "";
  const recordingId = params.get("recording");
  const filters: RecordingFilters = {};
  for (const name of RECORDING_FILTERS) {
    const value = params.get(name);
    if (value && !(reciter && name === "reciter")) filters[name] = value;
  }
  const [searchText, setSearchText] = useState(search);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [current, setCurrent] = useState<Recording | null>(null);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  const [preparing, setPreparing] = useState<{ id: string; status: string } | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const wanted = searchText.trim();
    if (wanted === search) return;
    const timer = window.setTimeout(() => setParams({ search: wanted, recording: null }), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [searchText, search, setParams]);

  const key = new URLSearchParams({
    sort,
    ...filters,
    ...(reciter && { reciter }),
    ...(search && { search }),
    ...(recordingId && { recording: recordingId }),
  }).toString();

  useEffect(() => {
    const controller = new AbortController();
    fetchRecordings(key, 1, controller.signal)
      .then((next) => {
        setLoaded(next);
        setError(null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(LOAD_ERROR);
      });
    return () => controller.abort();
  }, [key, attempt]);

  const ready = loaded?.key === key;
  const surahNumber = filters.surah ? Number(filters.surah) : undefined;
  // Choosing a reciter, year or type is looking for a recording, not a surah.
  const showSurahs = !reciter && !recordingId && Object.keys(filters).every((name) => name === "surah");
  const activeFilters = Object.keys(filters).length;

  async function loadMore() {
    if (!loaded) return;
    setLoadingMore(true);
    try {
      const next = await fetchRecordings(key, loaded.page + 1);
      setLoaded((prev) =>
        prev?.key === next.key ? {
              ...next,
              results: [...prev.results, ...next.results],
              likes: prev.likes && next.likes && { ...prev.likes, ...next.likes },
            } : prev,
      );
    } catch {
      setError(LOAD_ERROR);
    } finally {
      setLoadingMore(false);
    }
  }

  function chooseFilter(name: RecordingFilter, value: string) {
    setError(null);
    setParams({ [name]: value, recording: null });
  }

  function clearFilters() {
    setError(null);
    setParams(Object.fromEntries(RECORDING_FILTERS.map((name) => [name, null])));
  }

  function showLike(id: string, like: RecordingLike) {
    setLoaded((prev) => prev && { ...prev, likes: { ...prev.likes, [id]: like } });
  }

  async function toggleLike({ id }: Recording) {
    if (!user) {
      setSignInOpen(true);
      return;
    }
    setError(null);
    const before = loaded?.likes?.[id] ?? NO_LIKES;
    const after = toggledLike(before);
    showLike(id, after);
    try {
      showLike(id, await sendLike(id, after.mine));
    } catch {
      showLike(id, before);
      setError(LIKE_ERROR);
    }
  }

  function togglePlay(recording: Recording) {
    const audio = audioRef.current;
    if (!audio) return;
    if (current?.id === recording.id) {
      if (audio.paused) void audio.play().catch(() => {});
      else audio.pause();
      return;
    }
    setError(null);
    setCurrent(recording);
    audio.src = recording.audioUrl;
    void audio.play().catch(() => {});
  }

  async function openInStudio(recording: Recording) {
    if (!user && signInAvailable) {
      setSignInOpen(true);
      return;
    }
    setError(null);
    setPreparing({ id: recording.id, status: "Starting…" });
    try {
      const { source, ...project } = await prepareForStudio(recording, (status) =>
        setPreparing({ id: recording.id, status }),
      );
      // Preparing takes a while; don't pull someone back who has moved on.
      if (!mountedRef.current) return;
      setTimelineProject({ ...project, sources: [source], preserveBackground: true });
      router.push("/studio");
    } catch (err) {
      setError(err instanceof Error ? err.message : "This recording could not be opened. Try again.");
      setPreparing(null);
    }
  }

  return (
    <div className="space-y-5">
      {!reciter && (
        <div>
          <Link href="/recordings/reciters" className="text-sm text-muted underline underline-offset-2 hover:text-fg">
            All reciters
          </Link>
        </div>
      )}

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-8">
        <aside
          data-tour="recordings-filters"
          className="space-y-4 rounded-2xl border border-border bg-surface p-4 lg:sticky lg:top-20 lg:z-10 lg:w-72 lg:shrink-0"
        >
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search surah, reciter or title"
            aria-label="Search the library"
            className="h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm text-fg outline-none transition-colors focus:border-border-strong"
          />
          <Button
            size="sm"
            variant="secondary"
            className="w-full lg:hidden"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            {filtersOpen ? "Hide filters" : `Filters${activeFilters > 0 ? ` (${activeFilters})` : ""}`}
          </Button>
          {loaded && (
            <div className={cn("lg:block", !filtersOpen && "hidden")}>
              <RecordingFilterSidebar
                options={loaded.options}
                filters={filters}
                hidden={reciter ? "reciter" : undefined}
                onChoose={chooseFilter}
                onClear={clearFilters}
              />
            </div>
          )}
        </aside>

        <div className="min-w-0 flex-1 space-y-4">
          {showSurahs && (
            <div className="pb-4">
              <SurahPicker search={search} surahNumber={surahNumber} />
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-fg"
            >
              <span>
                <MessageText text={error} />
              </span>
              {!ready && (
                <Button size="sm" onClick={() => setAttempt((n) => n + 1)}>
                  Try again
                </Button>
              )}
            </div>
          )}

          {!ready && !error && (
            <div className="flex justify-center py-16 text-muted">
              <Spinner className="h-6 w-6" />
            </div>
          )}

          {ready && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted" aria-live="polite">
                  {loaded.total === 0
                    ? "No recordings match. Try fewer filters."
                    : `${loaded.total.toLocaleString("en")} ${loaded.total === 1 ? "recording" : "recordings"}`}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {recordingId && (
                    <Button size="sm" variant="secondary" onClick={() => setParams({ recording: null })}>
                      Show all recordings
                    </Button>
                  )}
                  <ShareLink path={shareSearchPath} />
                  {loaded.likes && (
                    <div
                      role="group"
                      aria-label="Sort"
                      className="flex items-center gap-1 rounded-xl border border-border bg-surface p-1"
                    >
                      {SORTS.map(({ value, label }) => (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={sort === value}
                          onClick={() => setParams({ sort: value === "newest" ? null : value })}
                          className={cn(
                            "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                            sort === value ? "bg-white/15 text-fg" : "text-muted hover:text-fg",
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <ul data-tour="recordings-list" className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-4">
                {loaded.results.map((recording) => (
                  <RecordingCard
                    key={recording.id}
                    recording={recording}
                    like={loaded.likes && (loaded.likes[recording.id] ?? NO_LIKES)}
                    playing={playing && current?.id === recording.id}
                    studioStatus={preparing?.id === recording.id ? preparing.status : null}
                    studioBusy={preparing !== null}
                    onTogglePlay={() => togglePlay(recording)}
                    onToggleLike={() => void toggleLike(recording)}
                    onOpen={() => void openInStudio(recording)}
                  />
                ))}
              </ul>
              {loaded.hasMore && (
                <div className="flex justify-center pt-2">
                  <Button variant="secondary" disabled={loadingMore} onClick={() => void loadMore()}>
                    {loadingMore ? <Spinner className="h-4 w-4" /> : "Load more"}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <SignInDialog open={signInOpen} onClose={() => setSignInOpen(false)} />

      <div
        data-player={current ? "open" : undefined}
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg/95 backdrop-blur",
          !current && "hidden",
        )}
      >
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:flex-row sm:items-center sm:gap-5 sm:px-8">
          <div className="min-w-0 sm:w-64">
            <div className="truncate text-sm text-fg">{current && recordingHeading(current)}</div>
            <div className="truncate text-xs text-muted">
              {current &&
                [RECORDING_RECITERS[current.reciter], recordingOccasion(current)].filter(Boolean).join(", ")}
            </div>
          </div>
          <audio
            ref={audioRef}
            controls
            preload="none"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onError={() => setError("This recording did not load. Try another one.")}
            className="h-10 w-full shrink-0 sm:w-auto sm:flex-1 sm:shrink"
          />
        </div>
      </div>
    </div>
  );
}
