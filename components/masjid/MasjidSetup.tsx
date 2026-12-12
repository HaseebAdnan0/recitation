"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/controls";
import { Spinner } from "@/components/ui/Modal";
import { LOGO_TYPES } from "@/lib/branding/branding";
import { prepareLogo } from "@/lib/branding/client";
import { IMAM_NAME_MAX, MASJID_NAME_MAX, type Masjid } from "@/lib/masjid/masjid";

const TEXT_CLASS =
  "h-10 w-full min-w-0 rounded-xl border border-border bg-surface px-3 text-sm text-fg outline-none transition-colors focus:border-border-strong";
const NOT_SAVED = "Your masjid was not saved. Try again.";

async function saveMasjid(masjid: Masjid): Promise<Masjid> {
  const res = await fetch("/api/masjid", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(masjid),
  });
  const data = (await res.json().catch(() => null)) as { masjid?: Masjid; error?: string } | null;
  if (!res.ok || !data?.masjid) throw new Error(data?.error ?? NOT_SAVED);
  return data.masjid;
}

/** Asks for the masjid's name, logo and imam. */
export function MasjidSetup({
  masjid,
  onSaved,
  onCancel,
}: {
  masjid: Masjid | null;
  onSaved: (masjid: Masjid) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(masjid?.name ?? "");
  const [imam, setImam] = useState(masjid?.imam ?? "");
  const [image, setImage] = useState(masjid?.image ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function chooseLogo(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      setImage(await prepareLogo(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "This logo could not be read.");
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!image) return;
    setSaving(true);
    setError(null);
    try {
      onSaved(await saveMasjid({ name, imam, image }));
    } catch (err) {
      setError(err instanceof Error ? err.message : NOT_SAVED);
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="card space-y-4 p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-2">
          <Eyebrow>Masjid name</Eyebrow>
          <input value={name} maxLength={MASJID_NAME_MAX} required onChange={(e) => setName(e.target.value)} className={TEXT_CLASS} />
        </label>
        <label className="space-y-2">
          <Eyebrow>Imam (optional)</Eyebrow>
          <input value={imam} maxLength={IMAM_NAME_MAX} onChange={(e) => setImam(e.target.value)} className={TEXT_CLASS} />
        </label>
      </div>
      <label className="block space-y-2">
        <Eyebrow>Logo</Eyebrow>
        <span className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {image && <img src={image} alt="" className="h-10 w-10 object-contain" />}
          <input
            type="file"
            accept={LOGO_TYPES.join()}
            onChange={(e) => void chooseLogo(e.target.files?.[0])}
            className="block w-full text-sm text-muted file:me-4 file:rounded-lg file:border-0 file:bg-surface-2 file:px-4 file:py-2 file:text-sm file:text-fg"
          />
        </span>
      </label>
      <div className="flex items-center justify-end gap-2">
        {error && <p role="alert" className="me-auto text-sm text-red-300">{error}</p>}
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={!name.trim() || !image || saving}>
          {saving && <Spinner />}
          Save
        </Button>
      </div>
    </form>
  );
}
