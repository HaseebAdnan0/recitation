"use client";

import { LOGO_MAX_BYTES, LOGO_TYPES, type Branding } from "@/lib/branding/branding";

const UPLOAD_MAX_MB = 10;
/** Longest edges to try, largest first. A 2160p end screen shows a logo about this wide. */
const LOGO_EDGES = [1024, 768, 512, 256];
const LOGO_QUALITY = 0.92;
const SAVE_DELAY_MS = 800;

export async function loadBrandKit(): Promise<Branding | null> {
  const res = await fetch("/api/brand-kit", { cache: "no-store" });
  if (!res.ok) throw new Error("Your branding did not load.");
  return ((await res.json()) as { kit: Branding | null }).kit;
}

async function saveBrandKit(kit: Branding): Promise<void> {
  const res = await fetch("/api/brand-kit", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(kit),
  });
  if (res.ok) return;
  const data = (await res.json().catch(() => null)) as { error?: string } | null;
  throw new Error(data?.error ?? "Your branding was not saved. Change it again to retry.");
}

let saveTimer = 0;
let lastSave: Promise<void> = Promise.resolve();

/** Save the kit once the user stops changing it. Reports null, or what went wrong. */
export function saveBrandKitSoon(kit: Branding, onSettled: (error: string | null) => void): void {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    // One at a time, so an older save never lands after a newer one.
    lastSave = lastSave
      .then(() => saveBrandKit(kit))
      .then(
        () => onSettled(null),
        (err: unknown) => onSettled(err instanceof Error ? err.message : "Your branding was not saved."),
      );
  }, SAVE_DELAY_MS);
}

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, LOGO_QUALITY));
}

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Make an uploaded logo small enough to keep, as a data URL. */
export async function prepareLogo(file: File): Promise<string> {
  if (!LOGO_TYPES.includes(file.type)) throw new Error("Use a PNG, JPG or WebP logo.");
  if (file.size > UPLOAD_MAX_MB * 1024 * 1024) throw new Error(`Logos must be under ${UPLOAD_MAX_MB} MB.`);
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("This logo could not be read. Use a PNG, JPG or WebP file.");
  });
  try {
    for (const edge of LOGO_EDGES) {
      const scale = Math.min(1, edge / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(picture.width * scale));
      canvas.height = Math.max(1, Math.round(picture.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
      // Browsers that can't write WebP, such as Safari, give a PNG instead.
      const blob = await toBlob(canvas, "image/webp");
      if (blob && blob.size <= LOGO_MAX_BYTES) return await toDataUrl(blob);
    }
  } finally {
    picture.close();
  }
  throw new Error("This logo is too detailed. Use a simpler one.");
}
