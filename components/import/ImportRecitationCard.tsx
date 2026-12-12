"use client";

import { MessageText } from "@/components/ui/MessageText";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  AlignmentResult,
  AudioSource,
  VerseTiming,
  SpokenWord,
} from "@/lib/types";
import { getChapterVerses } from "@/lib/quran/api";
import {
  longestSegment,
  parseVerseKey,
  segmentLabel,
  segmentsLabel,
  segmentsOfSpan,
  segmentsOfTimings,
  spansOfSegments,
  type AyahSpan,
} from "@/lib/quran/segments";
import { useStudio } from "@/lib/store";
import { cn, range } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Eyebrow, Segmented, Toggle } from "@/components/ui/controls";
import { Modal, Spinner } from "@/components/ui/Modal";
import { MarkingReview } from "@/components/import/MarkingReview";
import { PassageEditor } from "@/components/import/PassageEditor";
import { useSession } from "@/components/auth/SessionProvider";
import { BRAND_NAME } from "@/lib/brand";
import { sharedLibraryPath } from "@/lib/library/source";
import { extractSpeechPieces } from "@/lib/clips/media";

type PublishStatus = "idle" | "uploading" | "saving" | "done" | "error";

/** Best-effort audio MIME from the filename when the browser leaves it blank. */
function guessAudioMime(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "mp3":
      return "audio/mpeg";
    case "m4a":
      return "audio/mp4";
    case "aac":
      return "audio/aac";
    case "wav":
      return "audio/wav";
    case "ogg":
      return "audio/ogg";
    case "webm":
      return "audio/webm";
    case "flac":
      return "audio/flac";
    default:
      return "audio/mpeg";
  }
}

const AUDIO_EXTENSIONS = new Set(["mp3", "m4a", "aac", "wav", "ogg", "opus", "webm", "flac"]);

/** Dropped files skip the picker's `accept` filter, so check them here. */
function isAudioFile(file: File): boolean {
  if (file.type.startsWith("audio/")) return true;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return AUDIO_EXTENSIONS.has(ext);
}

/** Which drop zone a file is being dragged over, for highlighting. */
type DragTarget = "card" | "field" | null;

/** Whether the ayahs recited are found from the speech or chosen by hand. */
type PassageMode = "detect" | "choose";

const PASSAGE_MODES: Array<{ value: PassageMode; label: string }> = [
  { value: "detect", label: "Detect automatically" },
  { value: "choose", label: "Choose myself" },
];

const DEFAULT_SPANS: AyahSpan[] = [{ start: { surah: 1, ayah: 1 }, end: { surah: 1, ayah: 7 } }];

type Step = "intro" | "config" | "aligning" | "review";

interface ReviewAyah {
  number: number;
  verseKey: string;
  arabic: string;
}

const INTRO_STEPS = [
  {
    title: "Upload your audio",
    text: "Choose an MP3 or other audio file of your own recitation.",
  },
  {
    title: "Find the ayahs",
    text: `${BRAND_NAME} detects the surahs and ayahs you recited, or you choose them yourself.`,
  },
  {
    title: "Detect timestamps",
    text: `${BRAND_NAME} transcribes the audio and lines up each ayah with the recording.`,
  },
  {
    title: "Review and build",
    text: "Adjust the detected boundaries, then build your video.",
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
  const { user } = useSession();

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("intro");

  // Publish-to-community state (review step).
  const [durationMs, setDurationMs] = useState(0);
  const [reciterName, setReciterName] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [publishStatus, setPublishStatus] = useState<PublishStatus>("idle");
  const [publishError, setPublishError] = useState<string | null>(null);

  // Config state.
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  // Object URL for the chosen file, created in the file-pick handler and read
  // from state during render (never derive a fresh ref value at render time).
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  // True once confirm() has handed the URL to the Studio session; prevents the
  // cleanup paths from revoking a URL the Studio now owns.
  const handedOffRef = useRef(false);
  const [passageMode, setPassageMode] = useState<PassageMode>("detect");
  const [spans, setSpans] = useState<AyahSpan[]>(DEFAULT_SPANS);

  // Alignment result + review state.
  const [verses, setVerses] = useState<VerseTiming[]>([]);
  const [spoken, setSpoken] = useState<SpokenWord[] | undefined>();
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** Arabic text of the recited ayahs by verse key (for the review screen). */
  const [arabicByKey, setArabicByKey] = useState<Map<string, string>>(
    new Map(),
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragTarget, setDragTarget] = useState<DragTarget>(null);

  const segments = useMemo(() => segmentsOfTimings(verses), [verses]);

  const reviewAyahs: ReviewAyah[] = useMemo(
    () =>
      verses.map(({ number, verseKey }) => ({
        number,
        verseKey,
        arabic: arabicByKey.get(verseKey) ?? "",
      })),
    [verses, arabicByKey],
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
    setPassageMode("detect");
    setSpans(DEFAULT_SPANS);
    setVerses([]);
    setWarnings([]);
    setError(null);
    setArabicByKey(new Map());
    setDurationMs(0);
    setReciterName("");
    setAnonymous(false);
    setPublishStatus("idle");
    setPublishError(null);
  }

  function close() {
    setOpen(false);
    // Defer reset so the modal can animate out cleanly.
    setTimeout(resetFlow, 0);
  }

  function selectFile(f: File | null) {
    // Drop any object URL bound to a previously-chosen file (it hasn't been
    // handed to the Studio yet, since picking a new file happens pre-confirm).
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    setObjectUrl(f ? URL.createObjectURL(f) : null);
    setFile(f);
    setError(null);
  }

  function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    selectFile(e.target.files?.[0] ?? null);
  }

  function droppedAudioFile(e: React.DragEvent): File | null {
    e.preventDefault();
    setDragTarget(null);
    const f = e.dataTransfer.files?.[0];
    if (!f) return null;
    if (!isAudioFile(f)) {
      setError("This file is not audio. Drop an MP3, M4A, WAV or other audio file.");
      return null;
    }
    return f;
  }

  function onDropOnCard(e: React.DragEvent) {
    const f = droppedAudioFile(e);
    setOpen(true);
    setStep("config");
    if (f) selectFile(f);
  }

  function onDropOnField(e: React.DragEvent) {
    const f = droppedAudioFile(e);
    if (f) selectFile(f);
  }

  function dragOverHandler(target: DragTarget) {
    return (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      setDragTarget(target);
    };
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
      setError("Choose an audio file first.");
      return;
    }
    setError(null);
    setStep("aligning");

    try {
      const url = objectUrl!;
      const detectedMs = await readAudioDuration(url);
      setDurationMs(detectedMs);

      const body = new FormData();
      for (const piece of await extractSpeechPieces(file)) {
        body.append("audio", piece.audio);
        body.append("offsetMs", String(piece.offsetMs));
      }
      if (passageMode === "choose") {
        body.set("segments", JSON.stringify(spans.flatMap(segmentsOfSpan)));
      }
      body.set("durationMs", String(detectedMs));

      const res = await fetch("/api/align", { method: "POST", body });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(data?.error ?? `Timestamp detection failed (error ${res.status}). Try again.`);
      }
      const data = (await res.json()) as AlignmentResult;
      const timings = data.passages?.flatMap((p) => p.verses) ?? data.verses;
      const recitedSurahs = [...new Set(timings.map((t) => parseVerseKey(t.verseKey).surah))];
      const texts = await Promise.all(recitedSurahs.map((n) => getChapterVerses(n, {}).catch(() => [])));
      setArabicByKey(new Map(texts.flat().map((v) => [v.verseKey, v.arabic])));
      setVerses(timings);
      setSpoken(data.spoken);
      setWarnings(data.warnings ?? []);
      setStep("review");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Timestamp detection failed. Try again.");
      setStep("config");
    }
  }

  /** Back to the form with the ayahs found filled in, ready to correct. */
  function correctPassages() {
    setSpans(spansOfSegments(segments));
    setPassageMode("choose");
    setStep("config");
  }

  /**
   * Publish the reviewed recitation to the community: upload the audio straight
   * to R2 with a presigned URL, then save the metadata + timings.
   */
  async function publishToCommunity() {
    if (!file || verses.length === 0) return;
    // The community lists one surah per recitation; the timings keep every passage.
    const main = longestSegment(segments)!;
    const publishTitle = title.trim() || segmentLabel(main);
    setPublishStatus("uploading");
    setPublishError(null);
    try {
      const contentType = file.type || guessAudioMime(file.name);

      // 1. Get a presigned upload target.
      const presignRes = await fetch("/api/recitations/create-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentType }),
      });
      if (!presignRes.ok) {
        const data = (await presignRes.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "The upload failed to start. Try again.");
      }
      const { uploadId, key, putUrl } = (await presignRes.json()) as {
        uploadId: string;
        key: string;
        putUrl: string;
      };

      // 2. Upload the audio bytes directly to R2.
      const putRes = await fetch(putUrl, {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body: file,
      });
      if (!putRes.ok) throw new Error("Upload failed. Check your connection and try again.");

      // 3. Save the recitation metadata.
      setPublishStatus("saving");
      const saveRes = await fetch("/api/recitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uploadId,
          key,
          title: publishTitle,
          surahNumber: main.surah,
          ayahStart: main.fromAyah,
          ayahEnd: main.toAyah,
          reciterName: reciterName.trim() || undefined,
          isAnonymous: anonymous,
          durationMs,
          timings: verses,
        }),
      });
      if (!saveRes.ok) {
        const data = (await saveRes.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "Saving the recitation failed. Try again.");
      }
      setPublishStatus("done");
    } catch (err) {
      setPublishStatus("error");
      setPublishError(err instanceof Error ? err.message : "Publishing failed. Try again.");
    }
  }

  function confirm() {
    const url = objectUrl;
    const [first] = segments;
    if (!url || !file || !first) return;
    const audio: AudioSource = {
      kind: "custom",
      url,
      name: file.name,
    };
    // The object URL now belongs to the studio session; don't revoke it on close.
    handedOffRef.current = true;
    setCustomProject({
      surahNumber: first.surah,
      ayahs: range(first.fromAyah, first.toAyah),
      audio,
      timings: verses,
      spoken,
      durationMs: durationMs > 0 ? durationMs : undefined,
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
      setArabicByKey(new Map());
      setDurationMs(0);
      setReciterName("");
      setAnonymous(false);
      setPublishStatus("idle");
      setPublishError(null);
    }, 0);
    router.push("/studio");
  }

  const modalTitle =
    step === "review"
      ? "Mark ayahs"
      : step === "aligning"
        ? "Detecting timestamps"
        : step === "config"
          ? "Add your audio"
          : "Import my recitation";

  return (
    <>
      {/* ── Entry card ── */}
      <button
        type="button"
        data-tour="home-import"
        onClick={() => setOpen(true)}
        onDragOver={dragOverHandler("card")}
        onDragLeave={() => setDragTarget(null)}
        onDrop={onDropOnCard}
        className={cn(
          "group flex w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-gold/40 bg-surface/40 p-8 text-center transition-colors hover:border-gold/70 hover:bg-surface",
          dragTarget === "card" && "border-gold bg-surface",
        )}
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
          {dragTarget === "card"
            ? "Drop to import this audio"
            : "Upload or drop your own audio and sync the ayahs"}
        </span>
      </button>

      <Modal open={open} onClose={close} title={modalTitle}>
        <div className="max-h-[70vh] overflow-y-auto p-5">
          {/* ── Step: intro ── */}
          {step === "intro" && (
            <div className="space-y-5">
              <p className="text-sm text-muted">
                Import your own recitation. {BRAND_NAME} lines up the audio with the
                ayahs for you.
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
                  <MessageText text={error} />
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
                    onDragOver={dragOverHandler("field")}
                    onDragLeave={() => setDragTarget(null)}
                    onDrop={onDropOnField}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-left text-sm transition-colors hover:border-border-strong",
                      file && "pr-10",
                      dragTarget === "field" && "border-dashed border-gold",
                    )}
                  >
                    <span className="min-w-0 truncate">
                      {file ? (
                        <span className="text-fg">{file.name}</span>
                      ) : (
                        <span className="text-muted">Choose or drop an audio file…</span>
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
                <Eyebrow>Surah and ayahs</Eyebrow>
                <Segmented options={PASSAGE_MODES} value={passageMode} onChange={setPassageMode} />
                {passageMode === "detect" ? (
                  <p className="text-xs text-muted">
                    {BRAND_NAME} listens to the audio and finds every surah and ayah recited.
                  </p>
                ) : (
                  <PassageEditor spans={spans} onChange={setSpans} />
                )}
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
                  {passageMode === "detect" ? "Find ayahs" : "Time ayahs"}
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
                  Detecting ayah timestamps…
                </div>
                <div className="text-sm text-muted">
                  Transcribing and aligning your recitation. This takes a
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
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3 py-2">
                <div className="min-w-0">
                  <Eyebrow>Ayahs found</Eyebrow>
                  <div className="text-sm text-fg">{segmentsLabel(segments)}</div>
                </div>
                <Button variant="secondary" size="sm" className="shrink-0" onClick={correctPassages}>
                  Change
                </Button>
              </div>
              {objectUrl && (
                <MarkingReview
                  audioUrl={objectUrl}
                  ayahs={reviewAyahs}
                  timings={verses}
                  onChange={setVerses}
                />
              )}

              {/* ── Share to community ── */}
              <div className="space-y-3 rounded-2xl border border-border bg-surface-2 p-4">
                <div className="flex items-center justify-between">
                  <Eyebrow>Publish to the Library</Eyebrow>
                  <span className="text-xs text-faint">Public</span>
                </div>

                {publishStatus === "done" ? (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-emerald/40 bg-emerald/10 px-3 py-2 text-sm text-emerald">
                      Published to the Library.
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setOpen(false);
                        setTimeout(resetFlow, 0);
                        router.push(sharedLibraryPath({ sort: "new" }));
                      }}
                    >
                      Open in the Library
                    </Button>
                  </div>
                ) : !user ? (
                  <p className="text-xs text-muted">
                    Sign in (top right) to publish this recitation in the public
                    Library. Others then play, upvote and remix your recitation.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-muted">
                      Publish this recitation publicly. Others then play, upvote
                      and open your recitation in the Studio.
                    </p>
                    {publishError && (
                      <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                        {publishError}
                      </div>
                    )}
                    <div className="space-y-2">
                      <Eyebrow>Reciter name (optional)</Eyebrow>
                      <input
                        value={reciterName}
                        onChange={(e) => setReciterName(e.target.value)}
                        placeholder="Who is reciting?"
                        maxLength={120}
                        className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-fg outline-none transition-colors placeholder:text-faint focus:border-border-strong"
                      />
                    </div>
                    <Toggle
                      label="Post anonymously"
                      checked={anonymous}
                      onChange={setAnonymous}
                    />
                    <Button
                      variant="gold"
                      size="sm"
                      onClick={() => void publishToCommunity()}
                      disabled={publishStatus === "uploading" || publishStatus === "saving"}
                    >
                      {publishStatus === "uploading" ? (
                        <>
                          <Spinner className="h-4 w-4" /> Uploading…
                        </>
                      ) : publishStatus === "saving" ? (
                        <>
                          <Spinner className="h-4 w-4" /> Saving…
                        </>
                      ) : (
                        "Publish to the Library"
                      )}
                    </Button>
                  </div>
                )}
              </div>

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
