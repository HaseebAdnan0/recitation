import { cn } from "@/lib/utils";

export type AnalysisStep = "download" | "extract" | "transcribe" | "analyse";

export const NO_PROGRESS: Record<AnalysisStep, number> = { download: 0, extract: 0, transcribe: 0, analyse: 0 };

const STEP_LABEL: Record<AnalysisStep, string> = {
  download: "Downloading the recitation",
  extract: "Extracting the audio",
  transcribe: "Transcribing and matching ayahs",
  analyse: "Analysing the audio",
};

/** How far each part of listening to a recording has come. */
export function AnalysisSteps({ steps, progress }: { steps: AnalysisStep[]; progress: Record<AnalysisStep, number> }) {
  /** Transcription reports no progress, so it shows half-full and pulsing while it runs. */
  const transcribing = progress.extract >= 1 && progress.transcribe < 1;
  const stepFill = (step: AnalysisStep) =>
    step === "transcribe" ? (progress.transcribe >= 1 ? 1 : transcribing ? 0.5 : 0) : progress[step];

  return (
    <section className="card space-y-3 p-5">
      {steps.map((step) => (
        <div key={step} className="space-y-1.5">
          <div className="flex justify-between text-xs text-muted">
            <span>{STEP_LABEL[step]}</span>
            {step !== "transcribe" && <span>{Math.round(progress[step] * 100)}%</span>}
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-surface-2">
            <div
              className={cn(
                "h-full rounded-full bg-emerald transition-[width]",
                step === "transcribe" && transcribing && "animate-pulse",
              )}
              style={{ width: `${Math.round(stepFill(step) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </section>
  );
}
