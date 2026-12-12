"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Ayah } from "@/lib/types";
import { useStudio } from "@/lib/store";
import {
  getSurah,
  getChapterVerses,
  getChapterTranslation,
} from "@/lib/quran/api";
import { cn } from "@/lib/utils";
import { passageOf, reviewPassage } from "@/lib/quran/waqf";
import { Button } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/controls";
import { ArchiveYearSelect } from "@/components/ui/ArchiveYearSelect";
import { ReciterSelect } from "@/components/ui/ReciterSelect";
import { Spinner } from "@/components/ui/Modal";
import { TranslationPicker } from "@/components/studio/TranslationPicker";
import { AyahRow } from "@/components/surah/AyahRow";
import { PassageWarnings } from "@/components/passage/PassageWarnings";
import { WordTrimmer } from "@/components/passage/WordTrimmer";

function placeLabel(place: "makkah" | "madinah"): string {
  return place === "makkah" ? "Meccan" : "Medinan";
}

function ayahCountLabel(count: number): string {
  return count === 1 ? "ayah" : "ayahs";
}

export function SurahView({ surahNumber }: { surahNumber: number }) {
  const router = useRouter();
  const surah = getSurah(surahNumber);

  const selectedAyahs = useStudio((s) => s.selectedAyahs);
  const translationId = useStudio((s) => s.config.translationId);
  const beginSurah = useStudio((s) => s.beginSurah);
  const toggleAyah = useStudio((s) => s.toggleAyah);
  const setSelectedAyahs = useStudio((s) => s.setSelectedAyahs);
  const clearSelection = useStudio((s) => s.clearSelection);
  const setTranslationId = useStudio((s) => s.setTranslationId);
  const startWord = useStudio((s) => s.startWord);
  const endWord = useStudio((s) => s.endWord);
  const setTrim = useStudio((s) => s.setTrim);
  const setPassage = useStudio((s) => s.setPassage);

  const [ayahs, setAyahs] = useState<Ayah[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [translationLoading, setTranslationLoading] = useState(false);

  // Stage the surah in the store on mount / when navigating between surahs.
  useEffect(() => {
    beginSurah(surahNumber);
  }, [surahNumber, beginSurah]);

  // Initial verse fetch (Arabic + active translation).
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getChapterVerses(surahNumber, { translationId, words: true })
      .then((verses) => {
        if (!cancelled) setAyahs(verses);
      })
      .catch(() => {
        if (!cancelled) setError("The surah failed to load. Check your connection and retry.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // Only the surah drives a full refetch; translation changes merge in below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surahNumber]);

  function handleTranslationChange(id: number) {
    setTranslationId(id);
    setTranslationLoading(true);
    getChapterTranslation(surahNumber, id)
      .then((map) => {
        setAyahs((prev) =>
          prev.map((a) => ({ ...a, translation: map.get(a.number) ?? a.translation })),
        );
      })
      .catch(() => {
        /* keep existing translation on failure */
      })
      .finally(() => setTranslationLoading(false));
  }

  const passage = useMemo(
    () => passageOf(selectedAyahs, { startWord, endWord }),
    [selectedAyahs, startWord, endWord],
  );
  const review = useMemo(
    () => (passage && ayahs.length ? reviewPassage(ayahs, passage) : null),
    [ayahs, passage],
  );

  const total = ayahs.length;
  const selectedCount = selectedAyahs.length;
  const allSelected = total > 0 && selectedCount === total;

  function handleSelectAll() {
    if (allSelected) {
      clearSelection();
    } else {
      setSelectedAyahs(ayahs.map((a) => a.number));
    }
  }

  function openStudio() {
    if (selectedCount === 0) return;
    router.push("/studio");
  }

  if (!surah) return null;

  return (
    <main className="mx-auto w-full max-w-3xl px-5 pb-32 pt-10 sm:px-8">
      {/* Back link */}
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-xs text-muted transition-colors hover:text-fg"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m15 18-6-6 6-6" />
        </svg>
        Library
      </Link>

      {/* Header */}
      <header className="mt-6 flex flex-col items-center text-center">
        <div className="arabic text-5xl text-gold sm:text-6xl">{surah.nameArabic}</div>
        <h1 className="mt-4 font-display text-3xl text-fg sm:text-4xl">
          {surah.nameSimple}
          <span className="ms-2 text-muted">({surah.nameEnglish})</span>
        </h1>
        <p className="mt-3 text-xs text-faint">
          {surah.versesCount} ayahs, {placeLabel(surah.revelationPlace)}
        </p>
        <div className="mt-6 flex w-full max-w-xl flex-col gap-2 sm:flex-row">
          <ReciterSelect className="w-full" />
          <ArchiveYearSelect className="w-full" />
        </div>
      </header>

      {/* Sticky action bar */}
      <div className="sticky top-0 z-20 -mx-5 mt-8 border-b border-border bg-bg/80 px-5 py-3 backdrop-blur sm:-mx-8 sm:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant={allSelected ? "emerald" : "secondary"}
            size="md"
            onClick={handleSelectAll}
            disabled={loading || total === 0}
          >
            {allSelected ? "Clear all" : "Select all"}
          </Button>
          <span className="text-sm text-muted">
            <span className="text-fg">{selectedCount}</span> {ayahCountLabel(selectedCount)} selected
          </span>
          <div className="ms-auto flex items-center gap-3">
            <div className="hidden items-center gap-2 sm:flex">
              <Eyebrow>Translation</Eyebrow>
              <div className="w-80">
                <TranslationPicker
                  value={translationId}
                  onChange={handleTranslationChange}
                />
              </div>
              {translationLoading && <Spinner className="text-faint" />}
            </div>
            <Button
              variant="gold"
              size="md"
              onClick={openStudio}
              disabled={selectedCount === 0}
            >
              Open studio
            </Button>
          </div>
        </div>
        {/* Mobile translation picker */}
        <div className="mt-3 flex items-center gap-2 sm:hidden">
          <div className="flex-1">
            <TranslationPicker
              value={translationId}
              onChange={handleTranslationChange}
            />
          </div>
          {translationLoading && <Spinner className="text-faint" />}
        </div>
        <PassageWarnings
          review={review}
          passage={passage}
          onApply={setPassage}
          className="mt-3"
        />
      </div>

      {/* Content */}
      <section className="mt-6">
        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border border-border bg-surface"
              />
            ))}
          </div>
        ) : error ? (
          <div className="card flex flex-col items-center gap-4 px-6 py-16 text-center">
            <p className="text-sm text-muted">{error}</p>
            <Button variant="secondary" size="sm" onClick={() => router.refresh()}>
              Retry
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {ayahs.map((a) => (
              <Fragment key={a.number}>
                <AyahRow
                  ayah={a}
                  selected={selectedAyahs.includes(a.number)}
                  onToggle={() => toggleAyah(a.number)}
                />
                {passage?.fromAyah === a.number && (
                  <WordTrimmer
                    ayah={a}
                    edge="start"
                    value={startWord}
                    onChange={(word) => setTrim({ startWord: word })}
                    stops={ayahs}
                  />
                )}
                {passage?.toAyah === a.number && (
                  <WordTrimmer
                    ayah={a}
                    edge="end"
                    value={endWord}
                    onChange={(word) => setTrim({ endWord: word })}
                    stops={ayahs}
                  />
                )}
              </Fragment>
            ))}
          </div>
        )}
      </section>

      {/* Floating bottom pill */}
      {selectedCount > 0 && (
        <div className="fixed inset-x-0 bottom-6 z-30 flex justify-center px-5">
          <button
            type="button"
            onClick={openStudio}
            className={cn(
              "flex items-center gap-3 rounded-full border border-emerald/40 bg-bg-soft/95 py-2.5 ps-5 pe-2.5",
              "shadow-2xl backdrop-blur transition-colors hover:border-emerald",
              "outline-none focus-visible:ring-2 focus-visible:ring-emerald/50",
            )}
          >
            <span className="text-sm text-fg">
              <span className="font-medium text-emerald">{selectedCount}</span>{" "}
              {ayahCountLabel(selectedCount)}
            </span>
            <span className="flex items-center gap-1.5 rounded-full bg-gold px-4 py-1.5 text-sm font-medium text-black">
              Open studio
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="rtl:-scale-x-100">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </span>
          </button>
        </div>
      )}
    </main>
  );
}
