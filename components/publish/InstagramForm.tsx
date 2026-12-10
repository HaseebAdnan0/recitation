"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, FIELD_CLASS, FormError, PublishDone, UploadProgress } from "@/components/publish/PublishForm";
import { openInstagramSignIn, postToInstagram } from "@/lib/publish/instagram-client";
import { INSTAGRAM_CAPTION_MAX, instagramProblem, type VideoFacts } from "@/lib/publish/limits";

type Stage = "form" | "uploading" | "processing" | "done";

export function InstagramForm({
  username,
  file,
  facts,
  defaultCaption,
  onAccountChange,
  onBack,
}: {
  username: string | null;
  file: File;
  /** Null until the preview has read the video's size and length. */
  facts: VideoFacts | null;
  defaultCaption: string;
  onAccountChange: () => Promise<void>;
  onBack: () => void;
}) {
  const [caption, setCaption] = useState(defaultCaption);
  const [stage, setStage] = useState<Stage>("form");
  const [progress, setProgress] = useState(0);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const stopListeningRef = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      stopListeningRef.current?.();
    },
    [],
  );

  function connect() {
    setError(null);
    stopListeningRef.current?.();
    stopListeningRef.current = openInstagramSignIn((result) => {
      if (result === "connected") void onAccountChange();
      if (result === "failed") setError("Connecting to Instagram failed. Try again.");
    });
  }

  async function disconnect() {
    setError(null);
    const res = await fetch("/api/instagram/disconnect", { method: "POST" }).catch(() => null);
    if (!res?.ok) return setError("Disconnecting failed. Check your connection and try again.");
    await onAccountChange();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;
    setError(null);
    setProgress(0);
    setStage("uploading");
    try {
      const permalink = await postToInstagram(file, caption.trim(), {
        onProgress: setProgress,
        onProcessing: () => setStage("processing"),
        signal,
      });
      setLink(permalink);
      setStage("done");
    } catch (err) {
      if (signal.aborted) return;
      setError(err instanceof Error ? err.message : "Posting to Instagram failed. Try again.");
      setStage("form");
    }
  }

  function cancel() {
    abortRef.current?.abort();
    setStage("form");
  }

  if (stage === "done") {
    return <PublishDone message="Posted to Instagram." link={link} linkLabel="Open on Instagram" onBack={onBack} />;
  }

  if (!username) {
    return (
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-muted">
          Connect an Instagram Business or Creator account from your Meta business portfolio to post this video as a
          reel. For a personal account, use Share or download the video.
        </p>
        {error && <FormError>{error}</FormError>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onBack}>
            Back
          </Button>
          <Button variant="primary" onClick={connect}>
            Connect Instagram
          </Button>
        </div>
      </div>
    );
  }

  const message = error ?? (facts && instagramProblem(facts));
  const unsuitable = Boolean(facts && instagramProblem(facts));
  const busy = stage !== "form";
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="truncate text-muted">
          Posting to <span className="text-fg">@{username}</span>
        </span>
        <button
          type="button"
          onClick={disconnect}
          disabled={busy}
          className="shrink-0 text-muted underline hover:text-fg disabled:opacity-60"
        >
          Disconnect
        </button>
      </div>
      <Field label="Caption">
        <textarea
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          maxLength={INSTAGRAM_CAPTION_MAX}
          rows={4}
          disabled={busy}
          className={FIELD_CLASS}
        />
      </Field>

      {message && <FormError>{message}</FormError>}
      {stage === "uploading" && <UploadProgress label="Uploading" progress={progress} />}
      {stage === "processing" && (
        <UploadProgress label="Instagram is processing the video. Keep this page open." progress={null} />
      )}

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={busy ? cancel : onBack}
          // Past this point Instagram has the video, so cancelling would hide a reel that still posts.
          disabled={stage === "processing"}
        >
          {busy ? "Cancel" : "Back"}
        </Button>
        <Button type="submit" variant="primary" disabled={busy || unsuitable}>
          Post reel
        </Button>
      </div>
    </form>
  );
}
