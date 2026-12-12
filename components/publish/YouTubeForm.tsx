"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, FIELD_CLASS, FormError, PublishDone, UploadProgress } from "@/components/publish/PublishForm";
import { YOUTUBE_DESCRIPTION_MAX, YOUTUBE_TITLE_MAX, youtubeText } from "@/lib/publish/limits";
import { composePost, type PostSubject } from "@/lib/publish/post-text";
import type { PostText } from "@/lib/publish/reel";
import { writeWithAi } from "@/lib/publish/write-with-ai";
import {
  forgetGoogleAccount,
  loadGoogleSignIn,
  signInToGoogle,
  uploadToYouTube,
  type YouTubePrivacy,
} from "@/lib/publish/youtube";

type Stage = "form" | "signing-in" | "uploading" | "done";

function describe({ caption, hashtags }: PostText): string {
  return youtubeText([caption.trim(), hashtags.trim()].filter(Boolean).join("\n\n"), YOUTUBE_DESCRIPTION_MAX);
}

export function YouTubeForm({
  clientId,
  file,
  defaultTitle,
  subject,
  onBack,
}: {
  clientId: string;
  file: File;
  defaultTitle: string;
  subject: PostSubject;
  onBack: () => void;
}) {
  const [title, setTitle] = useState(() => youtubeText(defaultTitle, YOUTUBE_TITLE_MAX));
  const [description, setDescription] = useState(() => describe(composePost(subject)));
  const [writing, setWriting] = useState(false);
  const [privacy, setPrivacy] = useState<YouTubePrivacy>("private");
  const [madeForKids, setMadeForKids] = useState<"" | "yes" | "no">("");
  const [stage, setStage] = useState<Stage>("form");
  const [progress, setProgress] = useState(0);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const writingRef = useRef<AbortController | null>(null);

  useEffect(() => {
    loadGoogleSignIn().catch((err: Error) => setError(err.message));
    return () => {
      abortRef.current?.abort();
      writingRef.current?.abort();
    };
  }, []);

  async function write() {
    const controller = new AbortController();
    writingRef.current = controller;
    setError(null);
    setWriting(true);
    try {
      const written = await writeWithAi(subject, controller.signal);
      if (controller.signal.aborted) return;
      const post = composePost(subject, written);
      setTitle(youtubeText(post.title, YOUTUBE_TITLE_MAX));
      setDescription(describe(post));
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Writing with AI failed. Try again.");
    }
    if (!controller.signal.aborted) setWriting(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = youtubeText(title, YOUTUBE_TITLE_MAX);
    if (!cleanTitle) return setError("Enter a title.");

    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;
    setError(null);
    setProgress(0);
    setStage("signing-in");
    try {
      const token = await signInToGoogle(clientId);
      if (signal.aborted) return;
      setStage("uploading");
      const url = await uploadToYouTube(
        token,
        file,
        {
          title: cleanTitle,
          description: youtubeText(description, YOUTUBE_DESCRIPTION_MAX),
          privacy,
          madeForKids: madeForKids === "yes",
        },
        { onProgress: setProgress, signal },
      );
      setLink(url);
      setStage("done");
    } catch (err) {
      if (signal.aborted) return;
      setError(err instanceof Error ? err.message : "The upload failed. Try again.");
      setStage("form");
    }
  }

  function cancel() {
    abortRef.current?.abort();
    setStage("form");
  }

  if (stage === "done") {
    return (
      <PublishDone
        message="Uploaded to YouTube. Processing takes a few minutes."
        link={link}
        linkLabel="Open on YouTube"
        onBack={onBack}
      />
    );
  }

  const busy = stage !== "form";
  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={busy || writing} className="space-y-4">
        <Field label="Title">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={YOUTUBE_TITLE_MAX}
            required
            className={FIELD_CLASS}
          />
        </Field>
        <Field label="Description">
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={YOUTUBE_DESCRIPTION_MAX}
            rows={7}
            className={FIELD_CLASS}
          />
        </Field>
        <div className="flex items-center justify-between gap-3">
          <Button type="button" size="sm" variant="secondary" onClick={() => void write()} disabled={writing}>
            {writing ? "Writing…" : "Write with AI"}
          </Button>
          <span className="text-xs tabular-nums text-muted">
            {description.length} / {YOUTUBE_DESCRIPTION_MAX}
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Who sees the video">
            <select
              value={privacy}
              onChange={(e) => setPrivacy(e.target.value as YouTubePrivacy)}
              className={FIELD_CLASS}
            >
              <option value="private">Private: only you</option>
              <option value="unlisted">Unlisted: anyone with the link</option>
              <option value="public">Public: everyone</option>
            </select>
          </Field>
          <Field label="Made for kids">
            <select
              value={madeForKids}
              onChange={(e) => setMadeForKids(e.target.value as "yes" | "no")}
              required
              className={FIELD_CLASS}
            >
              <option value="" disabled>
                Choose one
              </option>
              <option value="no">No</option>
              <option value="yes">Yes</option>
            </select>
          </Field>
        </div>
      </fieldset>

      {error && <FormError>{error}</FormError>}

      {stage === "uploading" ? (
        <UploadProgress label="Uploading to YouTube" progress={progress} />
      ) : (
        <p className="text-xs leading-relaxed text-faint">
          By selecting Upload, you certify that you own all rights to this content or are authorized by the owner to
          publish it on YouTube, and that it complies with the{" "}
          <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer" className="underline hover:text-fg">
            YouTube Terms of Service
          </a>
          .{" "}
          See the{" "}
          <a href="/privacy-policy#youtube" target="_blank" rel="noreferrer" className="underline hover:text-fg">
            AyahTV privacy policy
          </a>
          .{" "}
          <button type="button" onClick={forgetGoogleAccount} className="underline hover:text-fg">
            Use another account
          </button>
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={busy ? cancel : onBack}>
          {busy ? "Cancel" : "Back"}
        </Button>
        <Button type="submit" variant="primary" disabled={busy}>
          {stage === "signing-in" ? "Waiting for Google…" : "Upload"}
        </Button>
      </div>
    </form>
  );
}
