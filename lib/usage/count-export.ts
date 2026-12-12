"use client";

/** Count a video against the month before it is made. Returns how to undo that. Throws when the plan has no time left. */
export async function countExport(durationMs: number): Promise<() => void> {
  const res = await fetch("/api/exports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ seconds: durationMs / 1000 }),
  }).catch(() => null);
  const data = (await res?.json().catch(() => null)) as { exportId?: string | null; error?: string } | null;
  if (!res?.ok) throw new Error(data?.error ?? "The export could not start. Check your connection and try again.");
  const exportId = data?.exportId;
  return () => {
    if (!exportId) return;
    void fetch(`/api/exports?id=${encodeURIComponent(exportId)}`, { method: "DELETE", keepalive: true }).catch(() => {});
  };
}
