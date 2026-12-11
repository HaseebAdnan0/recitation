"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RecordingCard } from "@/components/recordings/RecordingCard";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/controls";
import { Spinner } from "@/components/ui/Modal";
import { getSurah } from "@/lib/quran/api";
import { recordingHeading, recordingOccasion, setLabel } from "@/lib/recordings/labels";
import { prepareForStudio } from "@/lib/recordings/open-in-studio";
import {
  FEEL_LABELS,
  KIND_LABELS,
  PRAYER_LABELS,
  RECORDING_RECITERS,
  RECORDING_TABS,
  type Recording,
  type RecordingListResponse,
  type RecordingTab,
} from "@/lib/recordings/types";
import { GuidedTour, HelpTourButton, type TourStep } from "@/components/tour/GuidedTour";
import { useStudio } from "@/lib/store";
import { cn } from "@/lib/utils";

const TOUR_KEY = "ayahtv-recordings-tour-v1";
const TOUR_STEPS: TourStep[] = [
  {
    target: "recordings-tabs",
    title: "Choose a kind of recording",
    body: "Highlights are short, special moments. Ramadan has Taraweeh night by night, and Full Quran has complete recitations by year.",
  },
  {
    target: "recordings-filters",
    title: "Find what you want",
    body: "Choose a reciter first: the other filters then show what that reciter has. Search works in Arabic and English.",
  },
  {
    target: "recordings-list",
    title: "Listen, or make a video",
    body: "Press play to listen. Open in Studio finds the ayahs for you and loads the whole recording, ready to edit. Very long recordings are for listening only.",
  },
];

const SEARCH_DELAY_MS = 300;
const LOAD_ERROR = "The recordings failed to load. Check your connection and try again.";

type FilterName = "reciter" | "kind" | "surah" | "year" | "prayer" | "feel" | "set";
type Filters = Partial<Record<FilterName, string>>;
interface Choice {
  value: string;
  label: string;
}

function labelChoices(labels: Record<string, string>): Choice[] {
  return Object.entries(labels).map(([value, label]) => ({ value, label }));
}

/** The filters worth showing in a tab. */
function filtersFor(tab: RecordingTab, options: RecordingListResponse["options"]) {
  const filters: Array<{ name: FilterName; label: string; choices: Choice[] }> = [
    {
      name: "reciter",
      label: "All reciters",
      choices: options.reciters
        .map((id) => ({ value: id, label: RECORDING_RECITERS[id] ?? id }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    },
    { name: "kind", label: "All types", choices: options.kinds.map((k) => ({ value: k, label: KIND_LABELS[k] })) },
    { name: "set", label: "All sets", choices: options.sets.map((s) => ({ value: s, label: setLabel(s) })) },
    {
      name: "surah",
      label: "All surahs",
      choices: options.surahs.map((n) => ({ value: String(n), label: `${n}. ${getSurah(n)?.nameSimple ?? ""}` })),
    },
    { name: "year", label: "All years", choices: options.years.map((y) => ({ value: String(y), label: `${y} H` })) },
  ];
  if (tab === "prayers") filters.push({ name: "prayer", label: "All prayers", choices: labelChoices(PRAYER_LABELS) });
  if (tab === "highlights" || tab === "prayers") {
    filters.push({ name: "feel", label: "Any mood", choices: labelChoices(FEEL_LABELS) });
  }
  return filters.filter((f) => f.choices.length > 1);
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

export function RecordingsBrowser() {
  const router = useRouter();
  const setTimelineProject = useStudio((s) => s.setTimelineProject);

  const [tab, setTab] = useState<RecordingTab>("highlights");
  const [filters, setFilters] = useState<Filters>({});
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

  const key = new URLSearchParams({ tab, ...filters, ...(search && { search }) }).toString();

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

  async function loadMore() {
    if (!loaded) return;
    setLoadingMore(true);
    try {
      const next = await fetchRecordings(key, loaded.page + 1);
      setLoaded((prev) =>
        prev?.key === next.key ? { ...next, results: [...prev.results, ...next.results] } : prev,
      );
    } catch {
      setError(LOAD_ERROR);
    } finally {
      setLoadingMore(false);
    }
  }

  function chooseTab(next: RecordingTab) {
    setTab(next);
    setFilters({});
    setError(null);
  }

  function chooseFilter(name: FilterName, value: string) {
    setError(null);
    setFilters((prev) => {
      // The other filters list one reciter's choices, so they don't carry over.
      const next = name === "reciter" ? {} : { ...prev };
      if (value) next[name] = value;
      else delete next[name];
      return next;
    });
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
      <HelpTourButton onClick={() => setTourOpen(true)} label="How recordings work" />
      <GuidedTour
        steps={TOUR_STEPS}
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        storageKey={TOUR_KEY}
        label="Recordings guided tour"
      />

      <div data-tour="recordings-tabs" className="overflow-x-auto">
        <div className="min-w-[28rem]">
          <Tabs
            options={RECORDING_TABS.map(({ value, label }) => ({ value, label }))}
            value={tab}
            onChange={chooseTab}
          />
        </div>
      </div>

      <div data-tour="recordings-filters" className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="Search surah or title"
          aria-label="Search recordings"
          className="h-9 min-w-52 flex-1 rounded-xl border border-border bg-surface px-3 text-sm text-fg outline-none transition-colors focus:border-border-strong"
        />
        {loaded &&
          filtersFor(tab, loaded.options).map(({ name, label, choices }) => (
            <select
              key={name}
              aria-label={label}
              value={filters[name] ?? ""}
              onChange={(e) => chooseFilter(name, e.target.value)}
              className="h-9 max-w-52 rounded-xl border border-border bg-surface px-3 text-sm text-fg outline-none transition-colors focus:border-border-strong"
            >
              <option value="" className="bg-bg-soft">
                {label}
              </option>
              {choices.map((choice) => (
                <option key={choice.value} value={choice.value} className="bg-bg-soft">
                  {choice.label}
                </option>
              ))}
            </select>
          ))}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-fg"
        >
          {error}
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
          <p className="text-xs text-faint" aria-live="polite">
            {loaded.total === 0
              ? "No recordings match. Try fewer filters."
              : `${loaded.total.toLocaleString("en")} ${loaded.total === 1 ? "recording" : "recordings"}`}
          </p>
          <ul data-tour="recordings-list" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {loaded.results.map((recording) => (
              <RecordingCard
                key={recording.id}
                recording={recording}
                playing={playing && current?.id === recording.id}
                studioStatus={preparing?.id === recording.id ? preparing.status : null}
                studioBusy={preparing !== null}
                onTogglePlay={() => togglePlay(recording)}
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

      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg/95 backdrop-blur",
          !current && "hidden",
        )}
      >
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:gap-5 sm:px-8">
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
