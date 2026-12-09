"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { getSurah } from "@/lib/quran/api";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Modal";
import type { AdminReport } from "@/lib/community/types";

export function ReportsAdmin() {
  const { user, loading: sessionLoading } = useSession();
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/reports", { cache: "no-store" });
      if (res.status === 403) {
        setForbidden(true);
        setReports([]);
        return;
      }
      const data = (await res.json()) as { reports: AdminReport[] };
      setReports(data.reports ?? []);
    } catch {
      setReports([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (sessionLoading) return;
    if (!user || user.role !== "admin") {
      setForbidden(true);
      setLoading(false);
      return;
    }
    void load();
  }, [sessionLoading, user, load]);

  function togglePlay(report: AdminReport) {
    const el = audioRef.current;
    if (!el) return;
    if (playingId === report.recitationId) {
      el.pause();
      setPlayingId(null);
      return;
    }
    el.src = report.audioUrl;
    el.currentTime = 0;
    setPlayingId(report.recitationId);
    void el.play().catch(() => setPlayingId(null));
  }

  async function deleteRecitation(report: AdminReport) {
    if (!window.confirm(`Delete "${report.title}" and remove the recitation from the community?`)) {
      return;
    }
    setBusy(report.id);
    try {
      const res = await fetch(`/api/recitations/${report.recitationId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error();
      // Deleting the recitation cascades its reports — drop them all locally.
      setReports((prev) =>
        prev.filter((r) => r.recitationId !== report.recitationId),
      );
    } catch {
      // leave the row in place on failure
    } finally {
      setBusy(null);
    }
  }

  async function dismiss(report: AdminReport) {
    setBusy(report.id);
    try {
      const res = await fetch(`/api/admin/reports/${report.id}/resolve`, {
        method: "POST",
      });
      if (!res.ok) throw new Error();
      setReports((prev) => prev.filter((r) => r.id !== report.id));
    } catch {
      // leave the row in place on failure
    } finally {
      setBusy(null);
    }
  }

  if (sessionLoading || loading) {
    return (
      <div className="flex items-center justify-center py-16 text-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="rounded-2xl border border-border bg-surface px-4 py-12 text-center text-sm text-muted">
        This page is for administrators.
      </div>
    );
  }

  if (reports.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-surface px-4 py-12 text-center text-sm text-muted">
        No open reports. Nothing to review.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <audio ref={audioRef} className="hidden" />
      {reports.map((r) => {
        const surah = getSurah(r.surahNumber);
        const surahLabel = surah ? surah.nameSimple : `Surah ${r.surahNumber}`;
        return (
          <div
            key={r.id}
            className="space-y-3 rounded-2xl border border-border bg-surface-2 p-4"
          >
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => togglePlay(r)}
                aria-label={playingId === r.recitationId ? "Pause" : "Play"}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-emerald/40 bg-emerald/10 text-emerald transition-colors hover:bg-emerald/20"
              >
                {playingId === r.recitationId ? (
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
                <div className="truncate text-sm font-medium text-fg">{r.title}</div>
                <div className="mt-0.5 truncate text-xs text-muted">
                  {surahLabel}, {r.ayahEnd !== r.ayahStart ? "ayahs" : "ayah"} {r.ayahStart}
                  {r.ayahEnd !== r.ayahStart ? ` to ${r.ayahEnd}` : ""}
                  {r.reciterName ? `, ${r.reciterName}` : ""}
                </div>
                <div className="mt-0.5 truncate text-xs text-faint">
                  Owner: {r.ownerEmail}
                  {r.isAnonymous ? " (posted anonymously)" : ""}
                </div>
              </div>
              <span className="shrink-0 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-[11px] font-medium capitalize text-gold">
                {r.reason}
              </span>
            </div>

            {r.details && (
              <p className="rounded-xl border border-border bg-surface px-3 py-2 text-xs text-muted">
                {r.details}
              </p>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-faint">
                Reported by {r.reporterEmail ?? "unknown"}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void dismiss(r)}
                  disabled={busy === r.id}
                >
                  Dismiss
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => void deleteRecitation(r)}
                  disabled={busy === r.id}
                >
                  {busy === r.id ? <Spinner className="h-4 w-4" /> : "Delete"}
                </Button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
