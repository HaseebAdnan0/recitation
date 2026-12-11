"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { Button } from "@/components/ui/Button";
import { OpenProjectError } from "@/components/studio/OpenProjectError";
import { useOpenProject } from "@/hooks/useOpenProject";
import { deleteProject, listProjects } from "@/lib/projects/client";
import type { ProjectSummary } from "@/lib/projects/types";
import { useStudio } from "@/lib/store";

const LOAD_ERROR = "Your projects did not load. Try again.";

const messageOf = (err: unknown) => (err instanceof Error ? err.message : LOAD_ERROR);

const savedAt = (iso: string) =>
  `Saved ${new Date(iso).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" })}`;

/** The user's saved Studio projects, apart from the one that is open. */
export function SavedProjects({
  heading,
  emptyText,
  onOpened,
}: {
  heading?: string;
  emptyText?: string;
  onOpened?: () => void;
}) {
  const { user } = useSession();
  const userId = user?.id;
  const openId = useStudio((s) => s.projectId);
  const opener = useOpenProject();

  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (userId === undefined) return;
    let current = true;
    listProjects()
      .then((found) => current && setProjects(found))
      .catch(() => current && setError(LOAD_ERROR));
    return () => {
      current = false;
    };
  }, [userId]);

  async function open(id: string) {
    setError(null);
    if (await opener.open(id)) onOpened?.();
  }

  async function chooseFile(file: File) {
    if (await opener.chooseFile(file)) onOpened?.();
  }

  async function remove(project: ProjectSummary) {
    if (!window.confirm(`Delete "${project.title}"? You will not be able to undo this.`)) return;
    setDeletingId(project.id);
    try {
      await deleteProject(project.id);
      setProjects((prev) => prev && prev.filter(({ id }) => id !== project.id));
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setDeletingId(null);
    }
  }

  const shownError = opener.error ?? error;
  const isBusy = opener.busyId !== null || deletingId !== null;
  const others = projects?.filter(({ id }) => id !== openId) ?? [];
  if (others.length === 0 && !shownError) {
    return emptyText && projects ? <p className="text-sm text-muted">{emptyText}</p> : null;
  }

  return (
    <section className="space-y-3">
      {heading && <h2 className="text-sm font-medium text-fg">{heading}</h2>}
      {shownError && (
        <OpenProjectError
          error={shownError}
          isFileMissing={opener.isFileMissing}
          onChooseFile={(file) => void chooseFile(file)}
        />
      )}
      <ul className="max-h-80 space-y-2 overflow-y-auto">
        {others.map((project) => (
          <li
            key={project.id}
            className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3"
          >
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-fg">{project.title}</div>
              <div className="text-xs text-muted">{savedAt(project.updatedAt)}</div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button size="sm" variant="secondary" disabled={isBusy} onClick={() => void open(project.id)}>
                {opener.busyId === project.id ? "Opening…" : "Open"}
              </Button>
              <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => void remove(project)}>
                Delete
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
