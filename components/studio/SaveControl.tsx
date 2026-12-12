"use client";

import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useSession } from "@/components/auth/SessionProvider";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { OpenProjectError } from "@/components/studio/OpenProjectError";
import { SavedProjects } from "@/components/studio/SavedProjects";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useOpenProject } from "@/hooks/useOpenProject";
import { saveProject, SignedOutError, StaleProjectError } from "@/lib/projects/client";
import { useStudio } from "@/lib/store";

const AUTOSAVE_DELAY_MS = 1500;

type Status = "saving" | "saved" | "error";

/** Saves the open project to the user's account as they work. */
export function SaveControl({ title }: { title: string }) {
  const t = useTranslator();
  const { user, refresh } = useSession();
  const userId = user?.id;
  const project = useStudio(
    useShallow((s) => ({
      surahNumber: s.surahNumber,
      selectedAyahs: s.selectedAyahs,
      startWord: s.startWord,
      endWord: s.endWord,
      title: s.title,
      sources: s.sources,
      segments: s.segments,
      config: s.config,
    })),
  );
  const projectId = useStudio((s) => s.projectId);

  const [status, setStatus] = useState<Status>("saving");
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [conflict, setConflict] = useState<{ projectId: string; error: StaleProjectError } | null>(null);
  const isStale = conflict !== null && conflict.projectId === projectId;

  useEffect(() => {
    if (userId === undefined || project.segments.length === 0 || isStale) return;
    if (!projectId) {
      useStudio.setState({ projectId: crypto.randomUUID() });
      return;
    }
    let current = true;
    const timer = window.setTimeout(async () => {
      setStatus("saving");
      try {
        await saveProject(projectId, title, project);
        if (current) setStatus("saved");
      } catch (err) {
        if (err instanceof SignedOutError) void refresh();
        if (!current) return;
        if (err instanceof StaleProjectError) setConflict({ projectId, error: err });
        setStatus("error");
        setError(err instanceof Error ? err.message : null);
      }
    }, AUTOSAVE_DELAY_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [project, projectId, title, userId, attempt, refresh, isStale]);

  function resolveConflict() {
    setConflict(null);
    setStatus("saving");
  }

  if (userId === undefined) return null;

  return (
    <>
      <span aria-live="polite" className="hidden text-xs text-muted sm:inline">
        {status === "saving" && t("studio.saving")}
        {status === "saved" && t("studio.saved")}
      </span>
      {isStale && <StaleProject projectId={conflict.projectId} error={conflict.error} onResolved={resolveConflict} />}
      {status === "error" && !isStale && (
        <Button
          size="sm"
          variant="secondary"
          title={error ?? undefined}
          onClick={() => {
            setStatus("saving");
            setAttempt((n) => n + 1);
          }}
        >
          {t("studio.saveFailed")}
        </Button>
      )}
      <Button size="sm" variant="ghost" onClick={() => setProjectsOpen(true)}>
        {t("studio.projects")}
      </Button>
      <Modal open={projectsOpen} onClose={() => setProjectsOpen(false)} title={t("studio.yourProjects")}>
        <div className="max-h-[70dvh] overflow-y-auto p-5">
          <SavedProjects emptyText="No other projects yet." onOpened={() => setProjectsOpen(false)} />
        </div>
      </Modal>
    </>
  );
}

/** Asks which version to keep when the project changed somewhere else. */
function StaleProject({
  projectId,
  error,
  onResolved,
}: {
  projectId: string;
  error: StaleProjectError;
  onResolved: () => void;
}) {
  const [open, setOpen] = useState(true);
  const opener = useOpenProject();

  async function openLatest() {
    if (await opener.open(projectId)) onResolved();
  }

  async function chooseFile(file: File) {
    if (await opener.chooseFile(file)) onResolved();
  }

  function keepAsCopy() {
    useStudio.setState({ projectId: crypto.randomUUID() });
    onResolved();
  }

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Not saved
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Your changes are not saved">
        <div className="space-y-4 p-5">
          <p className="text-sm text-muted">{error.message}</p>
          {opener.error && (
            <OpenProjectError
              error={opener.error}
              isFileMissing={opener.isFileMissing}
              onChooseFile={(file) => void chooseFile(file)}
            />
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {error.canOpenLatest && (
              <Button variant="ghost" disabled={opener.busyId !== null} onClick={() => void openLatest()}>
                Drop mine and open the latest
              </Button>
            )}
            <Button variant="primary" onClick={keepAsCopy}>
              Save mine as a copy
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
