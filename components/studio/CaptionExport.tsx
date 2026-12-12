"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { PlanButton } from "@/components/ui/PlanButton";
import { captionFileName, useCaptionExport, type CaptionFormat } from "@/hooks/useCaptionExport";
import { downloadVideo } from "@/lib/batch/video-files";
import { toSrt, type CaptionTrack } from "@/lib/publish/captions";
import type { ExportInput } from "@/lib/render/exporter";

const ARABIC = "ar";

const FORMATS: Array<{ format: CaptionFormat; label: string; detail: string }> = [
  { format: "mov", label: "Transparent video", detail: "MOV" },
  { format: "zip", label: "Transparent images", detail: "PNG, SRT" },
];

interface CaptionExportProps {
  /** The video as it would be exported now, or null while it loads. */
  getInput: () => ExportInput | null;
  tracks: CaptionTrack[];
  disabled: boolean;
}

/** Downloads the text of the open project on its own, to lay over footage in a video editor. */
export function CaptionExport({ getInput, tracks, disabled }: CaptionExportProps) {
  const [open, setOpen] = useState(false);
  const { making, progress, error, start, cancel } = useCaptionExport();
  const percent = `${Math.round(progress * 100)}%`;
  const translation = tracks.find(({ language }) => language !== ARABIC);

  function make(format: CaptionFormat) {
    const input = getInput();
    if (input) void start(format, input, tracks);
  }

  function saveSubtitles({ language, cues }: CaptionTrack) {
    const subtitles = new Blob([toSrt(cues)], { type: "application/x-subrip" });
    downloadVideo(subtitles, captionFileName(getInput()?.fileName, `${language}.srt`));
  }

  return (
    <>
      <PlanButton feature="captionExport" disabled={disabled && !making} onClick={() => setOpen(true)}>
        {making ? `Captions ${percent}` : "Captions"}
      </PlanButton>
      <Modal open={open} onClose={() => setOpen(false)} title="Captions only">
        <ul className="divide-y divide-border px-5 py-2">
          {FORMATS.map(({ format, label, detail }) => (
            <CaptionRow key={format} label={label} detail={making === format ? percent : detail}>
              {making === format ? (
                <Button size="sm" variant="ghost" onClick={cancel}>
                  Cancel
                </Button>
              ) : (
                <Button size="sm" aria-label={`Download ${label}`} disabled={making !== null} onClick={() => make(format)}>
                  Download
                </Button>
              )}
            </CaptionRow>
          ))}
          {translation && (
            <CaptionRow label="Translation subtitles" detail="SRT">
              <Button size="sm" aria-label="Download Translation subtitles" onClick={() => saveSubtitles(translation)}>
                Download
              </Button>
            </CaptionRow>
          )}
        </ul>
        {error && (
          <p role="alert" className="px-5 pb-4 text-xs text-red-300">
            {error}
          </p>
        )}
      </Modal>
    </>
  );
}

function CaptionRow({ label, detail, children }: { label: string; detail: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="flex-1 text-sm text-fg">{label}</span>
      <span className="text-xs tabular-nums text-muted">{detail}</span>
      <span className="flex w-24 justify-end">{children}</span>
    </li>
  );
}
