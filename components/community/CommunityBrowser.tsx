"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUrlParams } from "@/hooks/useUrlParams";
import { useStudio } from "@/lib/store";
import { getSurah } from "@/lib/quran/api";
import { cn, formatDuration, range } from "@/lib/utils";
import { useSession } from "@/components/auth/SessionProvider";
import { SignInDialog } from "@/components/auth/SignInDialog";
import { ReportDialog } from "@/components/community/ReportDialog";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { ShareLink } from "@/components/ui/ShareLink";
import { Spinner } from "@/components/ui/Modal";
import type {
  CommunityRecitation,
  CommunityRecitationDetail,
  CommunitySort,
} from "@/lib/community/types";

async function fetchOne(id: string): Promise<{ results: CommunityRecitation[]; hasMore: boolean; disabled?: boolean }> {
  const res = await fetch(`/api/recitations/${encodeURIComponent(id)}`, { cache: "no-store" });
  const { recitation } = (await res.json()) as { recitation?: CommunityRecitationDetail };
  return { results: recitation ? [recitation] : [], hasMore: false };
}

export function CommunityBrowser() {
  const router = useRouter();
  const { user } = useSession();
  const canModerate = user?.role === "admin";
  const setCustomProject = useStudio((s) => s.setCustomProject);

  const [params, setParams] = useUrlParams();
  const sort: CommunitySort = params.get("sort") === "new" ? "new" : "top";
  const reciter = params.get("reciter") ?? "";
  const recitationId = params.get("recitation");
  const [reciters, setReciters] = useState<string[]>([]);

  const [items, setItems] = useState<CommunityRecitation[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [disabled, setDisabled] = useState(false);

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

      const qs = new URLSearchParams({ sort, page: String(nextPage) });
      if (reciter) qs.set("reciter", reciter);

      try {
        const data = recitationId ? await fetchOne(recitationId) : ((await (await fetch(`/api/recitations?${qs.toString()}`, { cache: "no-store" })).json()) as {
          results: CommunityRecitation[];
          hasMore: boolean;
          disabled?: boolean;
        });
        if (token !== reqRef.current) return;
        setDisabled(Boolean(data.disabled));
        setHasMore(data.hasMore);
        setPage(nextPage);
        setItems((prev) => (append ? [...prev, ...data.results] : data.results));
      } catch {
        if (token !== reqRef.current) return;
        setItems((prev) => (append ? prev : []));
      } finally {
        if (token === reqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [sort, reciter, recitationId],
  );

  // Reload when sort or reciter changes.
  useEffect(() => {
    void load(1, false);
  }, [load]);

  // Load the reciter filter options once.
  useEffect(() => {
    fetch("/api/reciters", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { reciters: string[] }) => setReciters(d.reciters ?? []))
      .catch(() => setReciters([]));
  }, []);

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

  if (disabled) {
    return (
      <div className="rounded-2xl border border-border bg-surface px-4 py-10 text-center text-sm text-muted">
        The community is not set up on this server yet.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Filter + sort bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl border border-border bg-surface p-1">
          {(["top", "new"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setParams({ sort: s === "top" ? null : s, recitation: null })}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors",
                sort === s ? "bg-white/15 text-fg" : "text-muted hover:text-fg",
              )}
            >
              {s === "top" ? "Top" : "Newest"}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {recitationId && (
            <Button size="sm" variant="secondary" onClick={() => setParams({ recitation: null })}>
              Show all recitations
            </Button>
          )}
          <ShareLink path={() => window.location.pathname + window.location.search} />
          <Dropdown
            label="Reciter"
            align="right"
            className="w-44"
            options={[
              { value: "", label: "All reciters" },
              ...[...new Set([...reciters, ...(reciter ? [reciter] : [])])].map((name) => ({ value: name, label: name })),
            ]}
            value={reciter}
            onChange={(next) => setParams({ reciter: next, recitation: null })}
          />
        </div>
      </div>

      {/* Shared, hidden audio element for previews. */}
      <audio ref={audioRef} className="hidden" />

      {loading ? (
        <div className="flex items-center justify-center py-16 text-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-border bg-surface px-4 py-12 text-center text-sm text-muted">
          No recitations yet. Import your own recitation and publish to start
          the community.
        </div>
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2">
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

          {hasMore && (
            <div className="flex justify-center pt-2">
              <Button
                variant="secondary"
                disabled={loadingMore}
                onClick={() => void load(page + 1, true)}
              >
                {loadingMore ? <Spinner className="h-4 w-4" /> : "Load more"}
              </Button>
            </div>
          )}
        </>
      )}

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
          <ShareLink title={item.title} path={() => `/community?recitation=${item.id}`} />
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
