"use client";

import { readFile, removeFiles, writeFile } from "@/lib/projects/browser-storage";
import { fileKeyPrefix, filesNeeded, packProject, unpackProject } from "@/lib/projects/pack";
import { migrateProject } from "@/lib/projects/migrate";
import type { ProjectSummary, StudioProject } from "@/lib/projects/types";
import { localMediaFor, registerLocalMedia } from "@/lib/render/media";

export class SignedOutError extends Error {}

/** A project needs a file that only another browser has. */
export class MissingFileError extends Error {
  constructor(
    readonly key: string,
    readonly fileName: string,
    isShared: boolean,
  ) {
    super(
      isShared
        ? `This project uses ${fileName}, which is only in the browser of the person who added it. Ask them to send you the file, then choose it here.`
        : `This project uses ${fileName}, which is not in this browser. Choose that file to open the project.`,
    );
  }
}

/** The project changed or went away since it was opened here, so saving would undo someone's work. */
export class StaleProjectError extends Error {
  constructor(
    message: string,
    readonly canOpenLatest: boolean,
  ) {
    super(message);
  }
}

const CONFLICT = 409;
const NOT_FOUND = 404;

class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { cache: "no-store", ...init });
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (res.status === 401) throw new SignedOutError(data?.error ?? "Sign in again to save your project.");
  if (!res.ok || !data) throw new RequestError(data?.error ?? "Something went wrong. Try again.", res.status);
  return data;
}

export async function listProjects(): Promise<ProjectSummary[]> {
  return (await request<{ projects: ProjectSummary[] }>("/api/projects")).projects;
}

export async function deleteProject(id: string): Promise<void> {
  await request(`/api/projects/${id}`, { method: "DELETE" });
  await removeFiles(fileKeyPrefix(id));
}

/** Object URLs whose files are already kept, by file key, so saving doesn't copy them again. */
const keptFiles = new Map<string, string>();

async function keepFile(key: string, url: string): Promise<void> {
  if (keptFiles.get(key) === url) return;
  await writeFile(key, localMediaFor(url) ?? (await (await fetch(url)).blob()));
  keptFiles.set(key, url);
}

/** The revision this page last opened or saved of each project. */
const revisions = new Map<string, string>();

async function putProject(id: string, title: string, project: StudioProject): Promise<void> {
  const packed = packProject(id, project);
  for (const [key, url] of packed.files) await keepFile(key, url);
  try {
    const { revision } = await request<{ revision: string }>(`/api/projects/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, project: packed.project, revision: revisions.get(id) ?? null }),
    });
    revisions.set(id, revision);
  } catch (err) {
    if (err instanceof RequestError && (err.status === CONFLICT || err.status === NOT_FOUND)) {
      throw new StaleProjectError(err.message, err.status === CONFLICT);
    }
    throw err;
  }
}

let lastSave: Promise<void> = Promise.resolve();

/**
 * Save a project to the user's account, and the files they added to this browser.
 * Saves take turns: each one needs the revision that the one before it made.
 */
export function saveProject(id: string, title: string, project: StudioProject): Promise<void> {
  const save = lastSave.catch(() => {}).then(() => putProject(id, title, project));
  lastSave = save;
  return save;
}

/** Let the user's team open and edit a project of theirs, or stop that. */
export async function setProjectShared(id: string, isShared: boolean): Promise<void> {
  await request(`/api/projects/${id}/share`, { method: isShared ? "PUT" : "DELETE" });
}

export function replaceMissingFile(key: string, file: File): Promise<void> {
  return writeFile(key, file);
}

export async function loadProject(id: string): Promise<StudioProject> {
  const { project: saved, revision, isShared } = await request<{
    project: StudioProject;
    revision: string;
    isShared: boolean;
  }>(`/api/projects/${id}`);
  const project = migrateProject(saved);
  const files = new Map<string, Blob>();
  for (const [key, name] of filesNeeded(project)) {
    const file = await readFile(key);
    if (!file) throw new MissingFileError(key, name, isShared);
    files.set(key, file);
  }
  const urls = new Map<string, string>();
  for (const [key, file] of files) {
    const url = URL.createObjectURL(file);
    registerLocalMedia(url, file);
    keptFiles.set(key, url);
    urls.set(key, url);
  }
  revisions.set(id, revision);
  return unpackProject(project, urls);
}
