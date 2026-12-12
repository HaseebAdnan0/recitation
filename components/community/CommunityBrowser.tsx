"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUrlParams } from "@/hooks/useUrlParams";
import { useStudio } from "@/lib/store";
import { getSurah } from "@/lib/quran/api";
import { cn, formatDuration, range } from "@/lib/utils";
import { useSession } from "@/components/auth/SessionProvider";
import { SignInDialog } from "@/components/auth/SignInDialog";
import { CommunityFilters, type CommunityFilter } from "@/components/community/CommunityFilters";
import { ReportDialog } from "@/components/community/ReportDialog";
import { LibrarySidebar } from "@/components/library/LibrarySidebar";
import { Button } from "@/components/ui/Button";
import { ShareLink } from "@/components/ui/ShareLink";
import { Spinner } from "@/components/ui/Modal";
import { shareSearchPath, sharedLibraryPath } from "@/lib/library/source";
import type {
  CommunityListResponse,
  CommunityRecitation,
  CommunityRecitationDetail,
  CommunitySort,
} from "@/lib/community/types";

const LOAD_ERROR = "The recitations failed to load. Check your connection and try again.";
const NOT_FOUND = 404;

const SORTS: Array<{ value: CommunitySort; label: string }> = [
  { value: "top", label: "Top" },
  { value: "new", label: "Newest" },
];

function emptyMessage({ disabled, isNarrowed }: { disabled: boolean; isNarrowed: boolean }): string {
  if (disabled) return "Sharing is not set up on this server yet.";
  if (isNarrowed) return "No recitations match. Try fewer filters.";
  return "No recitations yet. Import your own recitation and publish it to be the first.";
}

async function fetchOne(id: string): Promise<Pick<CommunityListResponse, "results" | "hasMore" | "disabled">> {
  const res = await fetch(`/api/recitations/${encodeURIComponent(id)}`, { cache: "no-store" });
  if (!res.ok && res.status !== NOT_FOUND) throw new Error(`HTTP ${res.status}`);
  const { recitation } = (await res.json()) as { recitation?: CommunityRecitationDetail };
  return { results: recitation ? [recitation] : [], hasMore: false };
}

async function fetchPage(query: string): Promise<CommunityListResponse> {
  const res = await fetch(`/api/recitations?${query}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as CommunityListResponse;
}

/** The library's recitations shared by people. */
export function CommunityBrowser() {
  const router = useRouter();
  const { user } = useSession();
  const canModerate = user?.role === "admin";
  const setCustomProject = useStudio((s) => s.setCustomProject);

  const [params, setParams] = useUrlParams();
  const sort: CommunitySort = params.get("sort") === "new" ? "new" : "top";
  const reciter = params.get("reciter") ?? "";
  const surah = params.get("surah") ?? "";
  const search = params.get("search") ?? "";
  const recitationId = params.get("recitation");
  const isNarrowed = Boolean(reciter || surah || search || recitationId);

  const [items, setItems] = useState<CommunityRecitation[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [authOpen, setAuthOpen] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<CommunityRecitation | null>(null);

  // Single shared audio element for previewing cards.
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  // Guard against out-of-order responses when filters change quickly.
  const reqRef = useRef(0);

  const load = useCallback(
    async (nextPage: number, append: boolean) => {
      const token = ++reqRef.current;
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      const qs = new URLSearchParams({ sort, page: String(nextPage) });
      if (reciter) qs.set("reciter", reciter);
      if (surah) qs.set("surah", surah);
      if (search) qs.set("search", search);

      try {
        const data = recitationId ? await fetchOne(recitationId) : await fetchPage(qs.toString());
        if (token !== reqRef.current) return;
        setDisabled(Boolean(data.disabled));
        setHasMore(data.hasMore);
        setPage(nextPage);
        setItems((prev) => (append ? [...prev, ...data.results] : data.results));
      } catch {
        if (token !== reqRef.current) return;
        setItems((prev) => (append ? prev : []));
        setError(LOAD_ERROR);
      } finally {
        if (token === reqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [sort, reciter, surah, search, recitationId],
  );

  // Reload when the sort, search or filters change.
  useEffect(() => {
    void load(1, false);
  }, [load]);

  // Stop the shared player whenever it ends.
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const onEnded = () => setPlayingId(null);
    el.addEventListener("ended", onEnded);
    el.addEventListener("pause", onEnded);
    return () => {
      el.removeEventListener("ended", onEnded);
      el.removeEventListener("pause", onEnded);
    };
  }, []);

  function togglePlay(item: CommunityRecitation) {
    const el = audioRef.current;
    if (!el) return;
    if (playingId === item.id) {
      el.pause();
      return;
    }
    el.src = item.audioUrl;
    el.currentTime = 0;
    setPlayingId(item.id);
    void el.play().catch(() => setPlayingId(null));
  }

  async function toggleUpvote(item: CommunityRecitation) {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    // Optimistic update.
    const delta = item.upvotedByMe ? -1 : 1;
    setItems((prev) =>
      prev.map((r) =>
        r.id === item.id
          ? { ...r, upvotedByMe: !r.upvotedByMe, upvoteCount: r.upvoteCount + delta }
          : r,
      ),
    );
    try {
      const res = await fetch(`/api/recitations/${item.id}/upvote`, {
        method: "POST",
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { upvoted: boolean; count: number };
      setItems((prev) =>
        prev.map((r) =>
          r.id === item.id
            ? { ...r, upvotedByMe: data.upvoted, upvoteCount: data.count }
            : r,
        ),
      );
    } catch {
      // Revert on failure.
      setItems((prev) =>
        prev.map((r) =>
          r.id === item.id
            ? { ...r, upvotedByMe: item.upvotedByMe, upvoteCount: item.upvoteCount }
            : r,
        ),
      );
    }
  }

  async function openInStudio(item: CommunityRecitation) {
    setOpening(item.id);
    try {
      const res = await fetch(`/api/recitations/${item.id}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const { recitation } = (await res.json()) as {
        recitation: CommunityRecitationDetail;
      };
      setCustomProject({
        surahNumber: recitation.surahNumber,
        ayahs: range(recitation.ayahStart, recitation.ayahEnd),
        audio: { kind: "custom", url: recitation.audioUrl, name: recitation.title },
        timings: recitation.timings,
        title: recitation.title,
      });
      router.push("/studio");
    } catch {
      setOpening(null);
    }
  }

  function openReport(item: CommunityRecitation) {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    setReportTarget(item);
  }

  async function remove(item: CommunityRecitation) {
    if (!window.confirm(`Delete "${item.title}"? You will not be able to undo this.`)) return;
    const prev = items;
    setItems((cur) => cur.filter((r) => r.id !== item.id));
    try {
      const res = await fetch(`/api/recitations/${item.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
    } catch {
      setItems(prev); // restore on failure
    }
  }

  function chooseFilter(name: CommunityFilter, value: string) {
    setParams({ [name]: value, recitation: null });
  }

  return (
    <div className="space-y-5">
      <audio ref={audioRef} className="hidden" />

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-8">
        <LibrarySidebar activeFilters={[reciter, surah].filter(Boolean).length}>
          <CommunityFilters
            reciter={reciter}
            surah={surah}
            onChoose={chooseFilter}
            onClear={() => setParams({ reciter: null, surah: null })}
          />
        </LibrarySidebar>

        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-wrap items-center justify-end gap-2">
            {recitationId && (
              <Button size="sm" variant="secondary" onClick={() => setParams({ recitation: null })}>
                Show all recitations
              </Button>
            )}
            <ShareLink path={shareSearchPath} />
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
                  onClick={() => setParams({ sort: value === "top" ? null : value, recitation: null })}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    sort === value ? "bg-white/15 text-fg" : "text-muted hover:text-fg",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-fg"
            >
              <span>{error}</span>
              {items.length === 0 && (
                <Button size="sm" onClick={() => void load(1, false)}>
                  Try again
                </Button>
              )}
            </div>
          )}

          {loading && (
            <div className="flex items-center justify-center py-16 text-muted">
              <Spinner className="h-6 w-6" />
            </div>
          )}

          {!loading && !error && items.length === 0 && (
            <div className="rounded-2xl border border-border bg-surface px-4 py-12 text-center text-sm text-muted">
              {emptyMessage({ disabled, isNarrowed })}
            </div>
          )}

          {!loading && items.length > 0 && (
            <ul
              data-tour="recordings-list"
              className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-4"
            >
              {items.map((item) => (
                <RecitationCard
                  key={item.id}
                  item={item}
                  playing={playingId === item.id}
                  opening={opening === item.id}
                  canDelete={Boolean(item.ownedByMe) || canModerate}
                  canReport={!item.ownedByMe}
                  onTogglePlay={() => togglePlay(item)}
                  onUpvote={() => void toggleUpvote(item)}
                  onOpen={() => void openInStudio(item)}
                  onReport={() => openReport(item)}
                  onDelete={() => void remove(item)}
                />
              ))}
            </ul>
          )}

          {!loading && hasMore && (
            <div className="flex justify-center pt-2">
              <Button variant="secondary" disabled={loadingMore} onClick={() => void load(page + 1, true)}>
                {loadingMore ? <Spinner className="h-4 w-4" /> : "Load more"}
              </Button>
            </div>
          )}
        </div>
      </div>

      <SignInDialog open={authOpen} onClose={() => setAuthOpen(false)} />
      <ReportDialog
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        recitationId={reportTarget?.id ?? null}
        recitationTitle={reportTarget?.title ?? ""}
      />
    </div>
  );
}

function RecitationCard({
  item,
  playing,
  opening,
  canDelete,
  canReport,
  onTogglePlay,
  onUpvote,
  onOpen,
  onReport,
  onDelete,
}: {
  item: CommunityRecitation;
  playing: boolean;
  opening: boolean;
  canDelete: boolean;
  canReport: boolean;
  onTogglePlay: () => void;
  onUpvote: () => void;
  onOpen: () => void;
  onReport: () => void;
  onDelete: () => void;
}) {
  const surah = getSurah(item.surahNumber);
  const surahLabel = surah ? surah.nameSimple : `Surah ${item.surahNumber}`;
  const rangeLabel =
    item.ayahStart === item.ayahEnd
      ? `Ayah ${item.ayahStart}`
      : `Ayahs ${item.ayahStart} to ${item.ayahEnd}`;

  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-border bg-surface-2 p-4">
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={playing ? "Pause preview" : "Play preview"}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-emerald/40 bg-emerald/10 text-emerald transition-colors hover:bg-emerald/20"
        >
          {playing ? (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-fg">{item.title}</div>
          <div className="mt-0.5 truncate text-xs text-muted">
            {surahLabel}, {rangeLabel}
            {item.durationMs ? `, ${formatDuration(item.durationMs)}` : ""}
          </div>
          <div className="mt-0.5 truncate text-xs text-faint">
            {item.reciterName ? `${item.reciterName}, ` : ""}
            {item.isAnonymous ? "Anonymous" : item.authorName}
          </div>
        </div>

        <button
          type="button"
          onClick={onUpvote}
          aria-pressed={item.upvotedByMe ?? false}
          aria-label="Upvote"
          className={cn(
            "flex shrink-0 flex-col items-center gap-0.5 rounded-xl border px-2.5 py-1.5 text-xs transition-colors",
            item.upvotedByMe
              ? "border-emerald/60 bg-emerald/10 text-emerald"
              : "border-border bg-surface text-muted hover:border-border-strong hover:text-fg",
          )}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m12 19V5M5 12l7-7 7 7" />
          </svg>
          <span className="tabular-nums">{item.upvoteCount}</span>
        </button>
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button size="sm" variant="emerald" onClick={onOpen} disabled={opening}>
          {opening ? <Spinner className="h-4 w-4" /> : "Open in Studio"}
        </Button>
        <div className="flex items-center gap-1">
          <ShareLink title={item.title} path={() => sharedLibraryPath({ recitation: item.id })} />
          {canReport && (
            <Button size="sm" variant="ghost" onClick={onReport}>
              Report
            </Button>
          )}
          {canDelete && (
            <Button size="sm" variant="ghost" onClick={onDelete}>
              Delete
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}
