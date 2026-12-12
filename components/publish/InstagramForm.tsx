"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Slider, Toggle } from "@/components/ui/controls";
import { Field, FIELD_CLASS, FormError, PublishDone, UploadProgress } from "@/components/publish/PublishForm";
import { AccountPicker } from "@/components/publish/AccountPicker";
import { PostInAppButton } from "@/components/publish/PostInAppButton";
import { useAccountChoice } from "@/hooks/useAccountChoice";
import { useAccountConnection } from "@/hooks/useAccountConnection";
import { recordPost } from "@/lib/content-plan/client";
import type { PlatformAccounts } from "@/lib/publish/accounts";
import { postToInstagram } from "@/lib/publish/instagram-client";
import { INSTAGRAM_CAPTION_MAX, instagramProblem, type VideoFacts } from "@/lib/publish/limits";
import { composePost, type PostSubject } from "@/lib/publish/post-text";
import { joinCaption, readUsernames, reelProblem, type PostText, type ReelOptions } from "@/lib/publish/reel";
import { writeWithAi } from "@/lib/publish/write-with-ai";

type Stage = "form" | "uploading" | "processing" | "done";
type Settings = Omit<ReelOptions, "caption" | "collaborators">;

const DEFAULT_SETTINGS: Settings = {
  coverMs: 0,
  audioName: "",
  shareToFeed: true,
  isTrial: false,
  isAiGenerated: false,
};

export function InstagramForm({
  connected,
  file,
  facts,
  subject,
  onPickCover,
  onBack,
}: {
  connected: PlatformAccounts;
  file: File;
  /** Null until the preview has read the video's size and length. */
  facts: VideoFacts | null;
  subject: PostSubject;
  onPickCover: (seconds: number) => void;
  onBack: () => void;
}) {
  const [post, setPost] = useState<PostText>(() => composePost(subject));
  const [collaborators, setCollaborators] = useState("");
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [writing, setWriting] = useState(false);
  const [stage, setStage] = useState<Stage>("form");
  const [progress, setProgress] = useState(0);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inAppStatus, setInAppStatus] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const writingRef = useRef<AbortController | null>(null);
  const { account, ready, choose } = useAccountChoice(connected);
  const { error: connectionError, connect, disconnect } = useAccountConnection("instagram", connected.limit);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      writingRef.current?.abort();
    },
    [],
  );

  const editPost = (change: Partial<PostText>) => setPost((current) => ({ ...current, ...change }));
  const editSettings = (change: Partial<Settings>) => setSettings((current) => ({ ...current, ...change }));

  async function write() {
    const controller = new AbortController();
    writingRef.current = controller;
    setError(null);
    setWriting(true);
    try {
      const written = await writeWithAi(subject, controller.signal);
      if (!controller.signal.aborted) setPost(composePost(subject, written));
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Writing with AI failed. Try again.");
    }
    if (!controller.signal.aborted) setWriting(false);
  }

  function pickCover(seconds: number) {
    editSettings({ coverMs: Math.round(seconds * 1000) });
    onPickCover(seconds);
  }

  const reel: ReelOptions = { ...settings, caption: joinCaption(post), collaborators: readUsernames(collaborators) };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!account) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;
    setError(null);
    setProgress(0);
    setStage("uploading");
    try {
      const { mediaId, permalink } = await postToInstagram(account.id, file, reel, {
        onProgress: setProgress,
        onProcessing: () => setStage("processing"),
        signal,
      });
      setLink(permalink);
      recordPost(subject, {
        platform: "instagram",
        title: post.title,
        url: permalink ?? `https://www.instagram.com/${account.name.replace("@", "")}/`,
        externalId: mediaId,
        seconds: facts?.seconds ?? null,
        postedAt: new Date(),
      });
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

  if (!account) {
    return (
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-muted">
          Connect an Instagram Business or Creator account from your Meta business portfolio to post this video as a
          reel. For a personal account, use Share or download the video.
        </p>
        {connectionError && <FormError>{connectionError}</FormError>}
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

  const problem = (facts && instagramProblem(facts)) ?? reelProblem(reel);
  const message = error ?? connectionError ?? problem;
  const busy = stage !== "form";
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex items-center justify-between gap-3 text-sm">
        <AccountPicker account={account} ready={ready} onChoose={choose} disabled={busy} />
        <button
          type="button"
          onClick={() => void disconnect(account.id)}
          disabled={busy}
          className="shrink-0 text-muted underline hover:text-fg disabled:opacity-60"
        >
          Disconnect
        </button>
      </div>
      <fieldset disabled={busy || writing} className="min-w-0 space-y-3">
        <Field label="Title">
          <input value={post.title} onChange={(e) => editPost({ title: e.target.value })} className={FIELD_CLASS} />
        </Field>
        <Field label="Caption">
          <textarea
            value={post.caption}
            onChange={(e) => editPost({ caption: e.target.value })}
            rows={7}
            className={FIELD_CLASS}
          />
        </Field>
        <Field label="Hashtags">
          <textarea
            value={post.hashtags}
            onChange={(e) => editPost({ hashtags: e.target.value })}
            rows={2}
            className={FIELD_CLASS}
          />
        </Field>
        <div className="flex items-center justify-between gap-3">
          <Button type="button" size="sm" variant="secondary" onClick={() => void write()} disabled={writing}>
            {writing ? "Writing…" : "Write with AI"}
          </Button>
          <span className="text-xs tabular-nums text-muted">
            {reel.caption.length} / {INSTAGRAM_CAPTION_MAX}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Collaborators">
            <input
              value={collaborators}
              onChange={(e) => setCollaborators(e.target.value)}
              placeholder="@username, up to 3"
              autoCapitalize="none"
              className={FIELD_CLASS}
            />
          </Field>
          <Field label="Audio name">
            <input
              value={settings.audioName}
              onChange={(e) => editSettings({ audioName: e.target.value })}
              placeholder="Original audio"
              className={FIELD_CLASS}
            />
          </Field>
        </div>
        <Slider
          label="Cover"
          value={settings.coverMs / 1000}
          min={0}
          max={Math.max(0.1, Math.floor((facts?.seconds ?? 0) * 10) / 10)}
          step={0.1}
          suffix="s"
          onChange={pickCover}
        />
        <Toggle
          label="Show on profile grid"
          checked={settings.shareToFeed}
          onChange={(shareToFeed) => editSettings({ shareToFeed })}
        />
        <Toggle
          label="Trial: only non-followers see it"
          checked={settings.isTrial}
          onChange={(isTrial) => editSettings({ isTrial })}
        />
        <Toggle
          label="Label as made with AI"
          checked={settings.isAiGenerated}
          onChange={(isAiGenerated) => editSettings({ isAiGenerated })}
        />
      </fieldset>

      {message && <FormError>{message}</FormError>}
      {inAppStatus && (
        <p role="status" className="text-sm text-muted">
          {inAppStatus}
        </p>
      )}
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
        <PostInAppButton file={file} caption={reel.caption} onStatus={setInAppStatus} />
        <Button type="submit" variant="primary" disabled={busy || writing || Boolean(problem)}>
          Post reel
        </Button>
      </div>
    </form>
  );
}
