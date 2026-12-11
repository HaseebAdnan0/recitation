"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/auth/SessionProvider";
import { SignInDialog } from "@/components/auth/SignInDialog";
import { RecordingCard } from "@/components/recordings/RecordingCard";
import { RecordingFilterSidebar } from "@/components/recordings/RecordingFilterSidebar";
import { Button } from "@/components/ui/Button";
import { MessageText } from "@/components/ui/MessageText";
import { Spinner } from "@/components/ui/Modal";
import { recordingHeading, recordingOccasion } from "@/lib/recordings/labels";
import { LIKE_ERROR, NO_LIKES, sendLike, toggledLike } from "@/lib/recordings/send-like";
import { prepareForStudio } from "@/lib/recordings/open-in-studio";
import type { Recording, RecordingFilter, RecordingFilters, RecordingLike, RecordingListResponse, RecordingSort } from "@/lib/recordings/types";
import { GuidedTour, HelpTourButton, type TourStep } from "@/components/tour/GuidedTour";
import { useStudio } from "@/lib/store";
import { cn } from "@/lib/utils";

const TOUR_KEY = "ayahtv-recordings-tour-v1";
const TOUR_STEPS: TourStep[] = [
  {
    target: "recordings-filters",
    title: "Find what you want",
    body: "Choose a type, such as a clip, Salah or full surah, then a reciter and year. The numbers show how many recordings each choice has. Search works in Arabic and English.",
  },
  {
    target: "recordings-list",
    title: "Listen, or make a video",
    body: "Press play to listen. Open in Studio finds the ayahs for you and loads the whole recording, ready to edit. Very long recordings are for listening only.",
  },
];

const SORTS: Array<{ value: RecordingSort; label: string }> = [
  { value: "newest", label: "Newest" },
  { value: "popular", label: "Most liked" },
];
const SEARCH_DELAY_MS = 300;
const LOAD_ERROR = "The recordings failed to load. Check your connection and try again.";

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

/** The library, or one reciter's part of it. */
export function RecordingsBrowser({ reciter }: { reciter?: string }) {
  const router = useRouter();
  const setTimelineProject = useStudio((s) => s.setTimelineProject);

  const { user, signInAvailable } = useSession();
  const [signInOpen, setSignInOpen] = useState(false);
  const [sort, setSort] = useState<RecordingSort>("newest");
  const [filters, setFilters] = useState<RecordingFilters>({});
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [current, setCurrent] = useState<Recording | null>(null);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  const [preparing, setPreparing] = useState<{ id: string; status: string } | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchText.trim()), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  const key = new URLSearchParams({ sort, ...filters, ...(reciter && { reciter }), ...(search && { search }) }).toString();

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
    setFilters((prev) => {
      const next = { ...prev };
      if (value) next[name] = value;
      else delete next[name];
      return next;
    });
  }

  function clearFilters() {
    setError(null);
    setFilters({});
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
    <div className="space-y-5 pb-20">
      <div className="flex flex-wrap items-center gap-3">
        <HelpTourButton onClick={() => setTourOpen(true)} label="How recordings work" />
        {!reciter && (
          <Link href="/recordings/reciters" className="text-sm text-muted underline underline-offset-2 hover:text-fg">
            All reciters
          </Link>
        )}
      </div>
      <GuidedTour
        steps={TOUR_STEPS}
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        storageKey={TOUR_KEY}
        label="Recordings guided tour"
      />

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-8">
        <aside
          data-tour="recordings-filters"
          className="space-y-4 rounded-2xl border border-border bg-surface p-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-11rem)] lg:w-72 lg:shrink-0 lg:overflow-y-auto"
        >
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search surah or title"
            aria-label="Search recordings"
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
                        onClick={() => setSort(value)}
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
              <ul data-tour="recordings-list" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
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
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg/95 backdrop-blur",
          !current && "hidden",
        )}
      >
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:gap-5 sm:px-8">
          <div className="min-w-0 sm:w-64">
            <div className="truncate text-sm text-fg">{current && recordingHeading(current)}</div>
            <div className="truncate text-xs text-muted">{current && recordingOccasion(current)}</div>
          </div>
          <audio
            ref={audioRef}
            controls
            preload="none"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onError={() => setError("This recording did not load. Try another one.")}
            className="h-9 w-full flex-1"
          />
        </div>
      </div>
    </div>
  );
}
