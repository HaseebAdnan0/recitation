"use client";

import { useMemo, useState } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { FormError } from "@/components/publish/PublishForm";
import { InstagramForm } from "@/components/publish/InstagramForm";
import { ShareButton } from "@/components/publish/ShareButton";
import { YouTubeForm } from "@/components/publish/YouTubeForm";
import { usePublishing } from "@/hooks/usePublishing";
import type { VideoFacts } from "@/lib/publish/limits";
import { cn } from "@/lib/utils";

type View = "result" | "youtube" | "instagram";

/** The finished video, with every way to save or publish it. */
export function ExportResult({
  url,
  blob,
  fileName,
  title,
  onExportAgain,
}: {
  url: string;
  blob: Blob;
  fileName: string;
  title: string;
  onExportAgain: () => void;
}) {
  const [view, setView] = useState<View>("result");
  const [facts, setFacts] = useState<VideoFacts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { youtubeClientId, instagram, refresh } = usePublishing();
  const file = useMemo(() => new File([blob], fileName, { type: "video/mp4" }), [blob, fileName]);

  const back = () => setView("result");
  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-border bg-black">
        <video
          src={url}
          controls
          playsInline
          onLoadedMetadata={({ currentTarget: video }) =>
            setFacts({ bytes: blob.size, seconds: video.duration, width: video.videoWidth })
          }
          className={cn("w-full bg-black", view === "result" ? "max-h-[50vh]" : "max-h-[22vh]")}
        />
      </div>

      {view === "youtube" && youtubeClientId && (
        <YouTubeForm clientId={youtubeClientId} file={file} defaultTitle={title} onBack={back} />
      )}
      {view === "instagram" && instagram && (
        <InstagramForm
          username={instagram.username}
          file={file}
          facts={facts}
          defaultCaption={title}
          onAccountChange={refresh}
          onBack={back}
        />
      )}
      {view === "result" && (
        <>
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
              <ShareButton file={file} onError={setError} />
              <a href={url} download={fileName} className={buttonClass({ variant: "primary" })}>
                Download MP4
              </a>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
