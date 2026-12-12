"use client";

import { useMemo, useRef, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { ReviewLinkForm } from "@/components/review/ReviewLinkForm";
import { Button, buttonClass } from "@/components/ui/Button";
import { FormError } from "@/components/publish/PublishForm";
import { ConnectYouTube } from "@/components/publish/ConnectYouTube";
import { InstagramForm } from "@/components/publish/InstagramForm";
import { ShareButton } from "@/components/publish/ShareButton";
import { YouTubeForm } from "@/components/publish/YouTubeForm";
import { usePublishing } from "@/hooks/usePublishing";
import { planAllows } from "@/lib/plans/plans";
import type { VideoFacts } from "@/lib/publish/limits";
import type { PostSubject } from "@/lib/publish/post-text";
import type { CaptionTrack } from "@/lib/publish/captions";

type View = "result" | "youtube" | "instagram" | "review";

/** The finished video, with every way to save or publish it. */
export function ExportResult({
  url,
  blob,
  fileName,
  subject,
  captions,
  onExportAgain,
}: {
  url: string;
  blob: Blob;
  fileName: string;
  subject: PostSubject;
  captions: CaptionTrack[];
  onExportAgain: () => void;
}) {
  const [view, setView] = useState<View>("result");
  const [facts, setFacts] = useState<VideoFacts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { youtubeClientId, youtube, instagram } = usePublishing();
  const needsChannel = youtube !== null && !youtube.accounts.some(({ status }) => status === "ready");
  const { user } = useSession();
  const file = useMemo(() => new File([blob], fileName, { type: "video/mp4" }), [blob, fileName]);

  const videoRef = useRef<HTMLVideoElement>(null);

  function showMoment(seconds: number) {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.currentTime = seconds;
  }

  const back = () => setView("result");
  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <div className="overflow-hidden rounded-xl border border-border bg-black md:sticky md:top-0">
        <video
          ref={videoRef}
          src={url}
          controls
          playsInline
          onLoadedMetadata={({ currentTarget: video }) =>
            setFacts({ bytes: blob.size, seconds: video.duration, width: video.videoWidth })
          }
          className="max-h-[40vh] w-full bg-black md:max-h-[75vh]"
        />
      </div>

      {view === "youtube" && youtube && needsChannel && <ConnectYouTube limit={youtube.limit} onBack={back} />}
      {view === "youtube" && youtubeClientId && !needsChannel && (
        <YouTubeForm
          clientId={youtubeClientId}
          connected={youtube}
          file={file}
          facts={facts}
          subject={subject}
          captions={captions}
          onPickThumbnail={showMoment}
          onBack={back}
        />
      )}
      {view === "instagram" && instagram && (
        <InstagramForm
          connected={instagram}
          file={file}
          onPickCover={showMoment}
          facts={facts}
          subject={subject}
          onBack={back}
        />
      )}
      {view === "review" && <ReviewLinkForm file={file} onBack={back} />}
      {view === "result" && (
        <div className="space-y-4">
          {error && <FormError>{error}</FormError>}
          {(youtubeClientId || instagram) && (
            <div className="grid gap-2 sm:grid-flow-col sm:auto-cols-fr">
              {youtubeClientId && (
                <Button variant="secondary" onClick={() => setView("youtube")}>
                  Upload to YouTube
                </Button>
              )}
              {instagram && (
                <Button variant="secondary" onClick={() => setView("instagram")}>
                  Post to Instagram
                </Button>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" onClick={onExportAgain}>
              Export again
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              {user && planAllows(user.plan, "reviewLinks") && (
                <Button variant="secondary" onClick={() => setView("review")}>
                  Get review link
                </Button>
              )}
              <ShareButton file={file} onError={setError} />
              <a href={url} download={fileName} className={buttonClass({ variant: "primary" })}>
                Download MP4
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
