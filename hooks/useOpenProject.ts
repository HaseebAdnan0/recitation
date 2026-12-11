"use client";

import { useCallback, useState } from "react";
import { loadProject, MissingFileError, replaceMissingFile } from "@/lib/projects/client";
import { useStudio } from "@/lib/store";

const LOAD_ERROR = "This project did not load. Try again.";

const messageOf = (err: unknown) => (err instanceof Error ? err.message : LOAD_ERROR);

/** Opens saved projects, asking for a file that only another browser has. */
export function useOpenProject() {
  const openProject = useStudio((s) => s.openProject);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<{ id: string; key: string } | null>(null);

  const open = useCallback(
    async (id: string): Promise<boolean> => {
      setBusyId(id);
      setError(null);
      setMissing(null);
      try {
        openProject(id, await loadProject(id));
        return true;
      } catch (err) {
        if (err instanceof MissingFileError) setMissing({ id, key: err.key });
        setError(messageOf(err));
        return false;
      } finally {
        setBusyId(null);
      }
    },
    [openProject],
  );

  /** Keep the file that was missing, then open the project again. */
  async function chooseFile(file: File): Promise<boolean> {
    if (!missing) return false;
    try {
      await replaceMissingFile(missing.key, file);
    } catch (err) {
      setError(messageOf(err));
      return false;
    }
    return open(missing.id);
  }

  return { open, chooseFile, busyId, error, isFileMissing: missing !== null };
}
