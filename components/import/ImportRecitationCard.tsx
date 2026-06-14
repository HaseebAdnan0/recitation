"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  AlignmentResult,
  AudioSource,
  VerseTiming,
} from "@/lib/types";
import { getChapterVerses, getSurahs } from "@/lib/quran/api";
import { useStudio } from "@/lib/store";
import { clamp, cn, range } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/controls";
import { Modal, Spinner } from "@/components/ui/Modal";
import { MarkingReview } from "@/components/import/MarkingReview";

type Step = "intro" | "config" | "aligning" | "review";

interface ReviewAyah {
  number: number;
  verseKey: string;
  arabic: string;
}

const INTRO_STEPS = [
  {
    title: "Upload your audio",
    text: "Choose an mp3 or any audio file of your own recitation.",
  },
  {
    title: "Pick the passage",
    text: "Select the surah and the range of verses you recited.",
  },
  {
    title: "Auto-detect timing",
    text: "We transcribe the audio and align it to the verse text.",
  },
  {
    title: "Review & generate",
    text: "Fine-tune the detected boundaries, then build your video.",
  },
];

/** Read an audio file's duration (ms) via an off-DOM <audio> element. */
function readAudioDuration(objectUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const el = document.createElement("audio");
    el.preload = "metadata";
    const done = (ms: number) => {
      el.removeAttribute("src");
      resolve(ms);
    };
    el.onloadedmetadata = () => {
      const d = el.duration;
      done(Number.isFinite(d) && d > 0 ? Math.round(d * 1000) : 0);
    };
    el.onerror = () => done(0);
    el.src = objectUrl;
  });
}

export function ImportRecitationCard() {
  const router = useRouter();
  const setCustomProject = useStudio((s) => s.setCustomProject);

  const surahs = useMemo(() => getSurahs(), []);

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("intro");

  // Config state.
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  // Object URL for the chosen file, created in the file-pick handler and read
  // from state during render (never derive a fresh ref value at render time).
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  // True once confirm() has handed the URL to the Studio session; prevents the
  // cleanup paths from revoking a URL the Studio now owns.
  const handedOffRef = useRef(false);
  const [surahNumber, setSurahNumber] = useState(1);
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(7);

  // Alignment result + review state.
  const [verses, setVerses] = useState<VerseTiming[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** Known ayah text for the selected range (for the review screen). */
  const [arabicByNumber, setArabicByNumber] = useState<Map<number, string>>(
    new Map(),
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  const surah = surahs.find((s) => s.number === surahNumber);
  const versesCount = surah?.versesCount ?? 1;
  const clampedFrom = clamp(from, 1, versesCount);
  const clampedTo = clamp(to, clampedFrom, versesCount);
  const ayahNumbers = range(clampedFrom, clampedTo);
  const k = ayahNumbers.length;

  const reviewAyahs: ReviewAyah[] = useMemo(
    () =>
      ayahNumbers.map((n) => {
        const v = verses.find((t) => t.number === n);
        return {
          number: n,
          verseKey: v?.verseKey ?? `${surahNumber}:${n}`,
          arabic: arabicByNumber.get(n) ?? "",
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [verses, surahNumber, clampedFrom, clampedTo, arabicByNumber],
  );

  function resetFlow() {
    // Revoke the URL unless confirm() already handed it to the Studio.
    if (objectUrl && !handedOffRef.current) {
      URL.revokeObjectURL(objectUrl);
    }
    handedOffRef.current = false;
    setObjectUrl(null);
    setStep("intro");
    setTitle("");
    setFile(null);
    setSurahNumber(1);
    setFrom(1);
    setTo(7);
    setVerses([]);
    setWarnings([]);
    setError(null);
    setArabicByNumber(new Map());
  }

  function close() {
    setOpen(false);
    // Defer reset so the modal can animate out cleanly.
    setTimeout(resetFlow, 0);
  }

  function onSurahChange(n: number) {
    const s = surahs.find((x) => x.number === n);
    const count = s?.versesCount ?? 1;
    setSurahNumber(n);
    setFrom(1);
    setTo(count);
  }

  function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    // Drop any object URL bound to a previously-chosen file (it hasn't been
    // handed to the Studio yet, since picking a new file happens pre-confirm).
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    setObjectUrl(f ? URL.createObjectURL(f) : null);
    setFile(f);
    setError(null);
  }

  function clearFile() {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    setObjectUrl(null);
    setFile(null);
    setError(null);
    // Reset the native input so re-picking the same file still fires onChange.
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function runAlignment() {
    if (!file) {
      setError("Please choose an audio file first.");
      return;
    }
    setError(null);
    setStep("aligning");

    try {
      const url = objectUrl!;
      const durationMs = await readAudioDuration(url);

      const body = new FormData();
      body.set("audio", file);
      body.set("surah", String(surahNumber));
      body.set("from", String(clampedFrom));
      body.set("to", String(clampedTo));
      body.set("durationMs", String(durationMs));

      // Fetch alignment + known Arabic text (for the review screen) in parallel.
      const [res, allVerses] = await Promise.all([
        fetch("/api/align", { method: "POST", body }),
        getChapterVerses(surahNumber, {}).catch(() => []),
      ]);
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(data?.error ?? `Alignment failed (${res.status})`);
      }
      const data = (await res.json()) as AlignmentResult;
      const textMap = new Map<number, string>();
      for (const v of allVerses) textMap.set(v.number, v.arabic);
      setArabicByNumber(textMap);
      setVerses(data.verses);
      setWarnings(data.warnings ?? []);
      setStep("review");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Alignment failed.");
      setStep("config");
    }
  }

  function confirm() {
    const url = objectUrl;
    if (!url || !file) return;
    const audio: AudioSource = {
      kind: "custom",
      url,
      name: file.name,
    };
    // The object URL now belongs to the studio session; don't revoke it on close.
    handedOffRef.current = true;
    setCustomProject({
      surahNumber,
      ayahs: ayahNumbers,
      audio,
      timings: verses,
      title: title.trim() || undefined,
    });
    setOpen(false);
    setTimeout(() => {
      // Reset the rest of the local state. The URL is owned by the Studio now,
      // so we drop our reference without revoking it.
      setStep("intro");
      setTitle("");
      setFile(null);
      setObjectUrl(null);
      handedOffRef.current = false;
      setVerses([]);
      setWarnings([]);
      setError(null);
      setArabicByNumber(new Map());
    }, 0);
    router.push("/studio");
  }

  const modalTitle =
    step === "review"
      ? "Mark verses"
      : step === "aligning"
        ? "Detecting timestamps"
        : step === "config"
          ? "Configuration"
          : "Import my recitation";

  return (
    <>
      {/* ── Entry card ── */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group flex w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-gold/40 bg-surface/40 p-8 text-center transition-colors hover:border-gold/70 hover:bg-surface"
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-gold/40 text-gold transition-colors group-hover:border-gold/70">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </span>
        <span className="font-display text-xl italic text-fg">
          Import my recitation
        </span>
        <span className="max-w-xs text-sm text-muted">
          Upload your own audio and sync the verses
        </span>
      </button>

      <Modal open={open} onClose={close} title={modalTitle}>
        <div className="max-h-[70vh] overflow-y-auto p-5">
          {/* ── Step: intro ── */}
          {step === "intro" && (
            <div className="space-y-5">
              <p className="text-sm text-muted">
                Bring your own recitation and we&apos;ll line it up with the
                verses automatically.
              </p>
              <ol className="space-y-3">
                {INTRO_STEPS.map((s, i) => (
                  <li key={s.title} className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald/40 text-xs font-medium text-emerald">
                      {i + 1}
                    </span>
                    <div>
                      <div className="text-sm font-medium text-fg">
                        {s.title}
                      </div>
                      <div className="text-sm text-muted">{s.text}</div>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="flex justify-end">
                <Button variant="gold" onClick={() => setStep("config")}>
                  Get started
                </Button>
              </div>
            </div>
          )}

          {/* ── Step: config ── */}
          {step === "config" && (
            <div className="space-y-5">
              {error && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <Eyebrow>Title (optional)</Eyebrow>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="My recitation"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm outline-none transition-colors placeholder:text-faint focus:border-border-strong"
                />
              </div>

              <div className="space-y-2">
                <Eyebrow>Audio file</Eyebrow>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={onPickFile}
                  className="hidden"
                />
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-left text-sm transition-colors hover:border-border-strong",
                      file && "pr-10",
                    )}
                  >
                    <span className="min-w-0 truncate">
                      {file ? (
                        <span className="text-fg">{file.name}</span>
                      ) : (
                        <span className="text-muted">Choose an audio file…</span>
                      )}
                    </span>
                    {/* De-emphasized hint, not a separate-looking control. */}
                    {!file && (
                      <span className="shrink-0 text-xs text-faint">Browse</span>
                    )}
                  </button>
                  {file && (
                    <button
                      type="button"
                      onClick={clearFile}
                      aria-label="Remove audio file"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted outline-none transition-colors hover:text-fg focus-visible:ring-2 focus-visible:ring-emerald/40"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M18 6 6 18M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Eyebrow>Surah</Eyebrow>
                <select
                  value={surahNumber}
                  onChange={(e) => onSurahChange(Number(e.target.value))}
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-fg outline-none transition-colors focus:border-border-strong"
                >
                  {surahs.map((s) => (
                    <option key={s.number} value={s.number}>
                      {s.number}. {s.nameSimple} — {s.nameArabic} (
                      {s.versesCount} verses)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Eyebrow>From ayah</Eyebrow>
                  <input
                    type="number"
                    min={1}
                    max={versesCount}
                    value={clampedFrom}
                    onChange={(e) =>
                      setFrom(clamp(Number(e.target.value) || 1, 1, versesCount))
                    }
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-fg outline-none transition-colors focus:border-border-strong"
                  />
                </div>
                <div className="space-y-2">
                  <Eyebrow>To ayah</Eyebrow>
                  <input
                    type="number"
                    min={clampedFrom}
                    max={versesCount}
                    value={clampedTo}
                    onChange={(e) =>
                      setTo(
                        clamp(
                          Number(e.target.value) || clampedFrom,
                          clampedFrom,
                          versesCount,
                        ),
                      )
                    }
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-fg outline-none transition-colors focus:border-border-strong"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <Button variant="ghost" onClick={() => setStep("intro")}>
                  Back
                </Button>
                <Button
                  variant="gold"
                  onClick={runAlignment}
                  disabled={!file}
                >
                  Auto-detect timestamps ({k} {k === 1 ? "verse" : "verses"})
                </Button>
              </div>
            </div>
          )}

          {/* ── Step: aligning ── */}
          {step === "aligning" && (
            <div className="flex flex-col items-center justify-center gap-4 py-12 text-center">
              <Spinner className="h-8 w-8 text-emerald" />
              <div className="space-y-1">
                <div className="text-sm font-medium text-fg">
                  Detecting verse timestamps…
                </div>
                <div className="text-sm text-muted">
                  Transcribing and aligning your recitation. This can take a
                  moment.
                </div>
              </div>
            </div>
          )}

          {/* ── Step: review ── */}
          {step === "review" && (
            <div className="space-y-4">
              {warnings.length > 0 && (
                <div className="space-y-1 rounded-xl border border-gold/40 bg-gold/10 px-3 py-2">
                  {warnings.map((w, i) => (
                    <div key={i} className="text-sm text-gold">
                      {w}
                    </div>
                  ))}
                </div>
              )}
              {objectUrl && (
                <MarkingReview
                  audioUrl={objectUrl}
                  ayahs={reviewAyahs}
                  timings={verses}
                  onChange={setVerses}
                />
              )}
              <div className="flex items-center justify-between gap-3">
                <Button variant="ghost" onClick={() => setStep("config")}>
                  Back
                </Button>
                <Button variant="emerald" onClick={confirm}>
                  Continue to Studio
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
