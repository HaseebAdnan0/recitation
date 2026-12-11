"use client";

import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useSession } from "@/components/auth/SessionProvider";
import { SavedProjects } from "@/components/studio/SavedProjects";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { saveProject, SignedOutError } from "@/lib/projects/client";
import { useStudio } from "@/lib/store";

const AUTOSAVE_DELAY_MS = 1500;

type Status = "saving" | "saved" | "error";

/** Saves the open project to the user's account as they work. */
export function SaveControl({ title }: { title: string }) {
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

  useEffect(() => {
    if (userId === undefined || project.segments.length === 0) return;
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
        setStatus("error");
        setError(err instanceof Error ? err.message : null);
      }
    }, AUTOSAVE_DELAY_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [project, projectId, title, userId, attempt, refresh]);

  if (userId === undefined) return null;

  return (
    <>
      <span aria-live="polite" className="hidden text-xs text-muted sm:inline">
        {status === "saving" && "Saving…"}
        {status === "saved" && "Saved"}
      </span>
      {status === "error" && (
        <Button
          size="sm"
          variant="secondary"
          title={error ?? undefined}
          onClick={() => {
            setStatus("saving");
            setAttempt((n) => n + 1);
          }}
        >
          Not saved. Try again
        </Button>
      )}
      <Button size="sm" variant="ghost" onClick={() => setProjectsOpen(true)}>
        Projects
      </Button>
      <Modal open={projectsOpen} onClose={() => setProjectsOpen(false)} title="Your projects">
        <div className="max-h-[70dvh] overflow-y-auto p-5">
          <SavedProjects emptyText="No other projects yet." onOpened={() => setProjectsOpen(false)} />
        </div>
      </Modal>
    </>
  );
}
