"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { Button } from "@/components/ui/Button";
import {
  deleteProject,
  listProjects,
  loadProject,
  MissingFileError,
  replaceMissingFile,
} from "@/lib/projects/client";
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
  const openProject = useStudio((s) => s.openProject);

  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<{ project: ProjectSummary; key: string } | null>(null);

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

  async function open(project: ProjectSummary) {
    setBusyId(project.id);
    setError(null);
    setMissing(null);
    try {
      openProject(project.id, await loadProject(project.id));
      onOpened?.();
    } catch (err) {
      if (err instanceof MissingFileError) setMissing({ project, key: err.key });
      setError(messageOf(err));
    } finally {
      setBusyId(null);
    }
  }

  async function chooseFile(file: File | undefined) {
    if (!file || !missing) return;
    try {
      await replaceMissingFile(missing.key, file);
      await open(missing.project);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function remove(project: ProjectSummary) {
    if (!window.confirm(`Delete "${project.title}"? You will not be able to undo this.`)) return;
    setBusyId(project.id);
    try {
      await deleteProject(project.id);
      setProjects((prev) => prev && prev.filter(({ id }) => id !== project.id));
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusyId(null);
    }
  }

  const others = projects?.filter(({ id }) => id !== openId) ?? [];
  if (others.length === 0 && !error) {
    return emptyText && projects ? <p className="text-sm text-muted">{emptyText}</p> : null;
  }

  return (
    <section className="space-y-3">
      {heading && <h2 className="text-sm font-medium text-fg">{heading}</h2>}
      {error && (
        <div role="alert" className="space-y-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-fg">
          <p>{error}</p>
          {missing && (
            <input
              type="file"
              accept="audio/*,video/*,image/*"
              aria-label="Choose the missing file"
              onChange={(e) => void chooseFile(e.target.files?.[0])}
            />
          )}
        </div>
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
              <Button size="sm" variant="secondary" disabled={busyId !== null} onClick={() => void open(project)}>
                {busyId === project.id ? "Opening…" : "Open"}
              </Button>
              <Button size="sm" variant="ghost" disabled={busyId !== null} onClick={() => void remove(project)}>
                Delete
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
