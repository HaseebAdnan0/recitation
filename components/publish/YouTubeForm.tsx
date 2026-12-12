"use client";

import { useEffect, useRef, useState } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { Slider, Toggle } from "@/components/ui/controls";
import { AccountPicker } from "@/components/publish/AccountPicker";
import { Field, FIELD_CLASS, FormError, PublishDone, UploadProgress } from "@/components/publish/PublishForm";
import { useAccountChoice } from "@/hooks/useAccountChoice";
import { recordPost } from "@/lib/content-plan/client";
import type { PlatformAccounts } from "@/lib/publish/accounts";
import { savedChannelToken } from "@/lib/publish/accounts-client";
import { YOUTUBE_DESCRIPTION_MAX, YOUTUBE_TITLE_MAX, youtubeText, type VideoFacts } from "@/lib/publish/limits";
import { composePost, videoTitle, type PostSubject } from "@/lib/publish/post-text";
import { readHashtags, type PostText } from "@/lib/publish/reel";
import { toSrt, type CaptionTrack } from "@/lib/publish/captions";
import { captureThumbnail, thumbnailProblem } from "@/lib/publish/thumbnail";
import { writeWithAi } from "@/lib/publish/write-with-ai";
import {
  addCaptions,
  addToPlaylist,
  createPlaylist,
  forgetGoogleAccount,
  listPlaylists,
  loadGoogleSignIn,
  setYouTubeThumbnail,
  signInToGoogle,
  uploadToYouTube,
  youtubeEditorLink,
  youtubeLink,
  YOUTUBE_CATEGORIES,
  YOUTUBE_LANGUAGES,
  type YouTubeDetails,
  type YouTubeLicense,
  type YouTubePlaylist,
  type YouTubePrivacy,
} from "@/lib/publish/youtube";

type Stage = "form" | "signing-in" | "uploading" | "finishing" | "done";
type Options = Omit<YouTubeDetails, "title" | "description" | "tags" | "publishAt" | "madeForKids">;

/** YouTube caps all tags together at 500 characters. */
const TAGS_MAX = 500;
const NO_PLAYLIST = "";
const NEW_PLAYLIST = "new";
const DEFAULT_OPTIONS: Options = {
  categoryId: "27",
  language: "en",
  audioLanguage: "ar",
  privacy: "private",
  notifySubscribers: true,
  embeddable: true,
  license: "youtube",
  alteredContent: false,
};

function describe({ caption, hashtags }: PostText): string {
  return youtubeText([caption.trim(), hashtags.trim()].filter(Boolean).join("\n\n"), YOUTUBE_DESCRIPTION_MAX);
}

function tagsFrom({ hashtags }: PostText): string {
  return readHashtags(hashtags)
    .map((tag) => tag.replace(/^#/, ""))
    .join(", ");
}

function readTags(text: string): string[] {
  const tags: string[] = [];
  let length = 0;
  for (const tag of text.split(",").map((t) => youtubeText(t.replace(/^#/, ""), TAGS_MAX))) {
    if (!tag || length + tag.length > TAGS_MAX) continue;
    tags.push(tag);
    length += tag.length;
  }
  return tags;
}

export function YouTubeForm({
  clientId,
  connected,
  file,
  facts,
  subject,
  captions,
  onPickThumbnail,
  onBack,
}: {
  clientId: string;
  /** Null when Google asks for access at each visit. */
  connected: PlatformAccounts | null;
  file: File;
  facts: VideoFacts | null;
  subject: PostSubject;
  captions: CaptionTrack[];
  onPickThumbnail: (seconds: number) => void;
  onBack: () => void;
}) {
  const [title, setTitle] = useState(() => videoTitle(subject, undefined, YOUTUBE_TITLE_MAX));
  const [description, setDescription] = useState(() => describe(composePost(subject)));
  const [tags, setTags] = useState(() => tagsFrom(composePost(subject)));
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [madeForKids, setMadeForKids] = useState<"" | "yes" | "no">("");
  const [publishAt, setPublishAt] = useState("");
  const [thumbnailAt, setThumbnailAt] = useState(0);
  const [thumbnailImage, setThumbnailImage] = useState<File | null>(null);
  const [subtitles, setSubtitles] = useState(captions.length > 0);
  const [playlists, setPlaylists] = useState<YouTubePlaylist[] | null>(null);
  const [playlistId, setPlaylistId] = useState(NO_PLAYLIST);
  const [newPlaylist, setNewPlaylist] = useState("");
  const [writing, setWriting] = useState(false);
  const [stage, setStage] = useState<Stage>("form");
  const [progress, setProgress] = useState(0);
  const [link, setLink] = useState<string | null>(null);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const writingRef = useRef<AbortController | null>(null);

  const { account, ready, choose } = useAccountChoice(connected);
  const usesSavedChannel = connected !== null;

  useEffect(() => {
    if (!usesSavedChannel) loadGoogleSignIn().catch((err: Error) => setError(err.message));
    return () => {
      abortRef.current?.abort();
      writingRef.current?.abort();
    };
  }, [usesSavedChannel]);

  const accessToken = (manage: boolean) =>
    account ? savedChannelToken(account.id) : signInToGoogle(clientId, manage);

  function chooseChannel(id: string) {
    choose(id);
    setPlaylists(null);
    setPlaylistId(NO_PLAYLIST);
  }

  const usesManageScope = subtitles || Boolean(playlistId);
  const editOptions = (change: Partial<Options>) => setOptions((current) => ({ ...current, ...change }));

  async function write() {
    const controller = new AbortController();
    writingRef.current = controller;
    setError(null);
    setWriting(true);
    try {
      const written = await writeWithAi(subject, controller.signal);
      if (controller.signal.aborted) return;
      const post = composePost(subject, written);
      setTitle(videoTitle(subject, written.title, YOUTUBE_TITLE_MAX));
      setDescription(describe(post));
      setTags(tagsFrom(post));
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Writing with AI failed. Try again.");
    }
    if (!controller.signal.aborted) setWriting(false);
  }

  async function loadPlaylists() {
    setError(null);
    try {
      setPlaylists(await listPlaylists(await accessToken(true)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your playlists.");
    }
  }

  /** Steps after the upload. A failed one is reported without undoing the video. */
  async function finish(token: string, id: string): Promise<string[]> {
    const steps: Array<[string, () => Promise<void>]> = [
      [
        "Thumbnail",
        async () => setYouTubeThumbnail(token, id, thumbnailImage ?? (await captureThumbnail(file, thumbnailAt))),
      ],
    ];
    if (playlistId) {
      steps.push([
        "Playlist",
        async () => {
          const target =
            playlistId === NEW_PLAYLIST ? await createPlaylist(token, newPlaylist.trim(), options.privacy) : playlistId;
          await addToPlaylist(token, target, id);
        },
      ]);
    }
    if (subtitles) {
      for (const track of captions) {
        steps.push([
          `${track.name} subtitles`,
          () => addCaptions(token, id, { language: track.language, name: track.name, srt: toSrt(track.cues) }),
        ]);
      }
    }
    const failed: string[] = [];
    for (const [name, run] of steps) {
      try {
        await run();
      } catch (err) {
        failed.push(`${name}: ${err instanceof Error ? err.message : "failed."}`);
      }
    }
    return failed;
  }

  function pickThumbnail(seconds: number) {
    setThumbnailAt(seconds);
    setThumbnailImage(null);
    onPickThumbnail(seconds);
  }

  function pickThumbnailImage(image: File | undefined) {
    if (!image) return;
    const problem = thumbnailProblem(image);
    if (problem) return setError(problem);
    setError(null);
    setThumbnailImage(image);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = youtubeText(title, YOUTUBE_TITLE_MAX);
    if (!cleanTitle) return setError("Enter a title.");
    const publishTime = publishAt ? new Date(publishAt) : null;
    if (publishTime && publishTime.getTime() <= Date.now()) return setError("Pick a publish time in the future.");
    if (playlistId === NEW_PLAYLIST && !newPlaylist.trim()) return setError("Name the new playlist.");

    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;
    setError(null);
    setNotices([]);
    setProgress(0);
    setStage("signing-in");
    try {
      const token = await accessToken(usesManageScope);
      if (signal.aborted) return;
      setStage("uploading");
      const id = await uploadToYouTube(
        token,
        file,
        {
          ...options,
          title: cleanTitle,
          description: youtubeText(description, YOUTUBE_DESCRIPTION_MAX),
          tags: readTags(tags),
          publishAt: publishTime?.toISOString() ?? null,
          madeForKids: madeForKids === "yes",
        },
        { onProgress: setProgress, signal },
      );
      setLink(youtubeLink(id));
      setVideoId(id);
      recordPost(subject, {
        platform: "youtube",
        title: cleanTitle,
        url: youtubeLink(id),
        externalId: id,
        seconds: facts?.seconds ?? null,
        postedAt: publishTime ?? new Date(),
      });
      setStage("finishing");
      setNotices(await finish(token, id));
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
    const scheduled = publishAt ? ` It goes public ${new Date(publishAt).toLocaleString()}.` : "";
    return (
      <div className="space-y-3">
        {notices.length > 0 && (
          <FormError>
            The video uploaded, but YouTube refused some extras. {notices.join(" ")}
          </FormError>
        )}
        <PublishDone
          message={`Uploaded to YouTube. HD versions appear after YouTube finishes processing, which can take an hour.${scheduled}`}
          link={link}
          linkLabel="Open on YouTube"
          onBack={onBack}
        />
        {videoId && (
          <a
            href={youtubeEditorLink(videoId)}
            target="_blank"
            rel="noreferrer"
            className={buttonClass({ variant: "secondary", size: "sm" })}
          >
            Add end screen and cards
          </a>
        )}
      </div>
    );
  }

  const busy = stage !== "form";
  return (
    <form onSubmit={submit} className="space-y-4">
      {account && <AccountPicker account={account} ready={ready} onChoose={chooseChannel} disabled={busy} />}
      <fieldset disabled={busy || writing} className="min-w-0 space-y-3">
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
            rows={6}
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
        <Field label="Tags">
          <input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="quran, recitation"
            className={FIELD_CLASS}
          />
        </Field>

        <Slider
          label={thumbnailImage ? `Thumbnail: ${thumbnailImage.name}` : "Thumbnail"}
          value={thumbnailAt}
          min={0}
          max={Math.max(0.1, Math.floor((facts?.seconds ?? 0) * 10) / 10)}
          step={0.1}
          suffix="s"
          onChange={pickThumbnail}
        />
        <label className="block text-xs text-muted">
          <span className="underline hover:text-fg">Or upload an image</span>
          <input
            type="file"
            accept="image/jpeg,image/png"
            onChange={(e) => pickThumbnailImage(e.target.files?.[0])}
            className="sr-only"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Playlist">
            {playlists ? (
              <select value={playlistId} onChange={(e) => setPlaylistId(e.target.value)} className={FIELD_CLASS}>
                <option value={NO_PLAYLIST}>None</option>
                {playlists.map(({ id, title: name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
                <option value={NEW_PLAYLIST}>New playlist…</option>
              </select>
            ) : (
              <Button type="button" size="sm" variant="secondary" onClick={() => void loadPlaylists()}>
                Choose a playlist
              </Button>
            )}
          </Field>
          {playlistId === NEW_PLAYLIST ? (
            <Field label="New playlist name">
              <input value={newPlaylist} onChange={(e) => setNewPlaylist(e.target.value)} className={FIELD_CLASS} />
            </Field>
          ) : (
            <div className="hidden sm:block" />
          )}
          <Field label="Who sees the video">
            <select
              value={publishAt ? "scheduled" : options.privacy}
              onChange={(e) => editOptions({ privacy: e.target.value as YouTubePrivacy })}
              disabled={Boolean(publishAt)}
              className={FIELD_CLASS}
            >
              {publishAt && <option value="scheduled">Scheduled</option>}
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
          <Field label="Schedule">
            <input
              type="datetime-local"
              value={publishAt}
              onChange={(e) => setPublishAt(e.target.value)}
              className={FIELD_CLASS}
            />
          </Field>
          <Field label="Category">
            <select
              value={options.categoryId}
              onChange={(e) => editOptions({ categoryId: e.target.value })}
              className={FIELD_CLASS}
            >
              {YOUTUBE_CATEGORIES.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Title language">
            <select
              value={options.language}
              onChange={(e) => editOptions({ language: e.target.value })}
              className={FIELD_CLASS}
            >
              {YOUTUBE_LANGUAGES.map(({ code, name }) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Audio language">
            <select
              value={options.audioLanguage}
              onChange={(e) => editOptions({ audioLanguage: e.target.value })}
              className={FIELD_CLASS}
            >
              {YOUTUBE_LANGUAGES.map(({ code, name }) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="License">
            <select
              value={options.license}
              onChange={(e) => editOptions({ license: e.target.value as YouTubeLicense })}
              className={FIELD_CLASS}
            >
              <option value="youtube">Standard YouTube license</option>
              <option value="creativeCommon">Creative Commons</option>
            </select>
          </Field>
        </div>
        {captions.length > 0 && (
          <Toggle
            label={`Subtitles: ${captions.map(({ name }) => name).join(", ")}`}
            checked={subtitles}
            onChange={setSubtitles}
          />
        )}
        <Toggle
          label="Notify subscribers"
          checked={options.notifySubscribers}
          onChange={(notifySubscribers) => editOptions({ notifySubscribers })}
        />
        <Toggle
          label="Allow embedding"
          checked={options.embeddable}
          onChange={(embeddable) => editOptions({ embeddable })}
        />
        <Toggle
          label="Altered or synthetic content"
          checked={options.alteredContent}
          onChange={(alteredContent) => editOptions({ alteredContent })}
        />
      </fieldset>

      {error && <FormError>{error}</FormError>}

      {stage === "uploading" && <UploadProgress label="Uploading to YouTube" progress={progress} />}
      {stage === "finishing" && <UploadProgress label="Adding thumbnail, playlist and subtitles" progress={null} />}
      {!busy && (
        <p className="text-xs leading-relaxed text-faint">
          {!usesSavedChannel &&
            `Google will ask you to let AyahTV upload this video${usesManageScope ? " and add its subtitles and playlist" : ""}. `}
          Your Videos page keeps the link. By selecting Upload, you certify that
          you own all rights to this content or are authorized by the owner to publish it on YouTube, and that it complies with the{" "}
          <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer" className="underline hover:text-fg">
            YouTube Terms of Service
          </a>
          .{" "}
          See the{" "}
          <a href="/privacy-policy#youtube" target="_blank" rel="noreferrer" className="underline hover:text-fg">
            AyahTV privacy policy
          </a>
          .{" "}
          {!usesSavedChannel && (
            <button type="button" onClick={forgetGoogleAccount} className="underline hover:text-fg">
              Use another account
            </button>
          )}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={busy ? cancel : onBack} disabled={stage === "finishing"}>
          {busy ? "Cancel" : "Back"}
        </Button>
        <Button type="submit" variant="primary" disabled={busy || writing}>
          {stage === "signing-in" ? "Waiting for Google…" : "Upload"}
        </Button>
      </div>
    </form>
  );
}
