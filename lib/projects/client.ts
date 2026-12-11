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
  ) {
    super(`This project uses ${fileName}, which is not in this browser. Choose that file to open the project.`);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { cache: "no-store", ...init });
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (res.status === 401) throw new SignedOutError(data?.error ?? "Sign in again to save your project.");
  if (!res.ok || !data) throw new Error(data?.error ?? "Something went wrong. Try again.");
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

/** Save a project to the user's account, and the files they added to this browser. */
export async function saveProject(id: string, title: string, project: StudioProject): Promise<void> {
  const packed = packProject(id, project);
  for (const [key, url] of packed.files) await keepFile(key, url);
  await request(`/api/projects/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, project: packed.project }),
  });
}

export function replaceMissingFile(key: string, file: File): Promise<void> {
  return writeFile(key, file);
}

export async function loadProject(id: string): Promise<StudioProject> {
  const { project: saved } = await request<{ project: StudioProject }>(`/api/projects/${id}`);
  const project = migrateProject(saved);
  const files = new Map<string, Blob>();
  for (const [key, name] of filesNeeded(project)) {
    const file = await readFile(key);
    if (!file) throw new MissingFileError(key, name);
    files.set(key, file);
  }
  const urls = new Map<string, string>();
  for (const [key, file] of files) {
    const url = URL.createObjectURL(file);
    registerLocalMedia(url, file);
    keptFiles.set(key, url);
    urls.set(key, url);
  }
  return unpackProject(project, urls);
}
