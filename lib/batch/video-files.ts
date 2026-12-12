"use client";

// Finished videos wait on the browser's private disk space until they are
// saved, so a long batch does not fill memory. Nothing leaves the computer.

import type { KeptVideo } from "@/lib/batch/queue";

const FOLDER = "batch-videos";
/** Folders this old were left by a tab that closed before it could clear up. */
const LEFTOVER_MS = 24 * 60 * 60 * 1000;
/** How long a download may take to read its file before it goes. */
const DOWNLOAD_GRACE_MS = 60_000;

export interface VideoFile extends KeptVideo {
  open: () => Promise<Blob>;
}

export interface VideoFiles {
  /** An empty file to write to. Fails where the disk can't be used. */
  create: (name: string) => Promise<FileSystemFileHandle>;
  keep: (name: string, video: Blob) => Promise<VideoFile>;
  clear: () => void;
}

async function openFolder(name: string): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory();
  const parent = await root.getDirectoryHandle(FOLDER, { create: true });
  for await (const old of parent.keys()) {
    if (Date.now() - Number.parseInt(old, 10) > LEFTOVER_MS) await parent.removeEntry(old, { recursive: true });
  }
  return parent.getDirectoryHandle(name, { create: true });
}

async function removeFolder(name: string): Promise<void> {
  const root = await navigator.storage.getDirectory();
  const parent = await root.getDirectoryHandle(FOLDER);
  await parent.removeEntry(name, { recursive: true });
}

/** A place for one batch's videos. Where the disk can't be used, or is full, they stay in memory. */
export function createVideoFiles(): VideoFiles {
  const folderName = `${Date.now()}-${crypto.randomUUID()}`;
  const create = async (name: string) => (await openFolder(folderName)).getFileHandle(name, { create: true });
  return {
    create,
    keep: async (name, video) => {
      try {
        const handle = await create(name);
        const writable = await handle.createWritable();
        await writable.write(video);
        await writable.close();
        return { isInMemory: false, open: () => handle.getFile() };
      } catch {
        return { isInMemory: true, open: async () => video };
      }
    },
    clear: () => {
      window.setTimeout(() => void removeFolder(folderName).catch(() => {}), DOWNLOAD_GRACE_MS);
    },
  };
}

export function downloadVideo(video: Blob, fileName: string): void {
  const url = URL.createObjectURL(video);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_GRACE_MS);
}
